#!/usr/bin/env node
// Backfill a static WebP image variant across existing pack images in R2.
//
// Lists objects under `--prefix` (default `packs/`), skips any base key that
// already has `_${suffix}.webp`, resizes from `_full.webp` (falling back to
// `_md.webp` then `_sm.webp`) with `vipsthumbnail`, and uploads back to R2
// with the same headers `packages/queue/src/index.ts` writes on new uploads.
//
// Requires an R2 S3 API token (Cloudflare Dashboard -> R2 -> Manage R2 API
// Tokens -> Object Read & Write on `vgskins-assets`):
//
//   CLOUDFLARE_ACCOUNT_ID=... \
//   R2_ACCESS_KEY_ID=... \
//   R2_SECRET_ACCESS_KEY=... \
//   nix shell nixpkgs#vips --command \
//     node packages/queue/scripts/backfill-image-variant.mjs --dry-run
//
// Drop `--dry-run` (or add `--limit 10` first) to write objects.

import { execFile, spawn } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { parseArgs } from "node:util";

const CACHE_CONTROL = "public, max-age=31536000, immutable";
const CONTENT_TYPE = "image/webp";
const MAX_RETRIES = 3;

const { values: args } = parseArgs({
  options: {
    bucket: { type: "string", default: process.env.R2_BUCKET || "vgskins-assets" },
    prefix: { type: "string", default: "packs/" },
    suffix: { type: "string", default: "xs" },
    width: { type: "string", default: "128" },
    height: { type: "string", default: "112" },
    fit: { type: "string", default: "cover" },
    quality: { type: "string", default: "80" },
    concurrency: { type: "string", default: "16" },
    limit: { type: "string" },
    endpoint: { type: "string" },
    "dry-run": { type: "boolean", default: false },
    overwrite: { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (args.help) {
  console.log(`Usage: node packages/queue/scripts/backfill-image-variant.mjs [options]

Options:
  --bucket <name>       R2 bucket name (default: R2_BUCKET or vgskins-assets)
  --prefix <prefix>     Key prefix to scan (default: packs/)
  --suffix <suffix>     Target variant suffix (default: xs -> _xs.webp)
  --width <px>          Target width (default: 128)
  --height <px>         Target height (default: 112)
  --fit <mode>          cover | scale-down (default: cover)
  --quality <1-100>     WebP quality (default: 80)
  --concurrency <n>     Parallel workers (default: 16)
  --limit <n>           Stop after processing N missing images
  --endpoint <url>      Override S3 endpoint (default: R2 account endpoint)
  --dry-run             List and report counts without reading/writing images
  --overwrite           Regenerate even if _<suffix>.webp already exists

Environment:
  CLOUDFLARE_ACCOUNT_ID   Required unless --endpoint is set
  R2_ACCESS_KEY_ID        Required
  R2_SECRET_ACCESS_KEY    Required`);
  process.exit(0);
}

const width = parsePositiveInt(args.width, "width");
const height = parsePositiveInt(args.height, "height");
const quality = parsePositiveInt(args.quality, "quality");
const concurrency = parsePositiveInt(args.concurrency, "concurrency");
const limit = args.limit === undefined ? null : parsePositiveInt(args.limit, "limit");
if (args.fit !== "cover" && args.fit !== "scale-down") {
  throw new Error(`--fit must be "cover" or "scale-down", got ${JSON.stringify(args.fit)}`);
}
if (!/^[a-z0-9-]+$/i.test(args.suffix)) {
  throw new Error(`Invalid --suffix: ${JSON.stringify(args.suffix)}`);
}

const accessKeyId = requireEnv("R2_ACCESS_KEY_ID");
const secretAccessKey = requireEnv("R2_SECRET_ACCESS_KEY");
const endpoint = (
  args.endpoint || `https://${requireEnv("CLOUDFLARE_ACCOUNT_ID")}.r2.cloudflarestorage.com`
).replace(/\/+$/, "");

function parsePositiveInt(raw, name) {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`--${name} must be a positive integer, got ${JSON.stringify(raw)}`);
  }
  return n;
}

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function sha256Hex(data) {
  return createHash("sha256").update(data).digest("hex");
}

function hmac(key, data) {
  return createHmac("sha256", key).update(data).digest();
}

function rfc3986(value) {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function encodeS3Path(bucket, key = "") {
  const segments = [bucket, ...(key ? key.split("/") : [])];
  return `/${segments.map(rfc3986).join("/")}`;
}

function decodeXmlEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos);/gi, (match, entity) => {
    const lower = entity.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    if (lower.startsWith("#x")) return String.fromCodePoint(Number.parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return String.fromCodePoint(Number.parseInt(lower.slice(1), 10));
    return match;
  });
}

function extractXmlTag(xml, tag) {
  const match = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml);
  return match ? decodeXmlEntities(match[1]) : null;
}

function extractAllXmlTags(xml, tag) {
  const results = [];
  const regex = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g");
  let match = regex.exec(xml);
  while (match !== null) {
    results.push(decodeXmlEntities(match[1]));
    match = regex.exec(xml);
  }
  return results;
}

async function s3Request({ method, key = "", query = {}, headers = {}, body = Buffer.alloc(0) }) {
  const url = new URL(`${endpoint}${encodeS3Path(args.bucket, key)}`);
  const queryEntries = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const canonicalQuery = queryEntries
    .map(([k, v]) => `${rfc3986(k)}=${rfc3986(String(v))}`)
    .join("&");
  if (canonicalQuery) url.search = `?${canonicalQuery}`;

  const payloadHash = sha256Hex(body);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const normalizedHeaders = {
    host: url.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  for (const [name, value] of Object.entries(headers)) {
    normalizedHeaders[name.toLowerCase()] = String(value).trim();
  }

  const sortedHeaderNames = Object.keys(normalizedHeaders).sort();
  const canonicalHeaders = sortedHeaderNames
    .map((name) => `${name}:${normalizedHeaders[name]}\n`)
    .join("");
  const signedHeaders = sortedHeaderNames.join(";");
  const canonicalRequest = [
    method,
    url.pathname,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, "auto");
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  const requestHeaders = {
    ...normalizedHeaders,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  delete requestHeaders.host;

  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const init = { method, headers: requestHeaders };
      if (method !== "GET" && method !== "HEAD") init.body = body;
      const response = await fetch(url, init);
      if (response.ok) return response;
      const text = await response.text().catch(() => "");
      const retryable = response.status === 429 || response.status >= 500;
      const error = new Error(
        `S3 ${method} ${key || "/"} failed (${response.status}): ${text.slice(0, 300)}`
      );
      if (!retryable || attempt === MAX_RETRIES) throw error;
      lastError = error;
    } catch (error) {
      if (attempt === MAX_RETRIES) throw error;
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 300 * 2 ** attempt));
  }
  throw lastError;
}

async function listAllKeys(prefix) {
  const keys = [];
  let continuationToken;
  let pages = 0;
  for (;;) {
    const response = await s3Request({
      method: "GET",
      query: {
        "list-type": "2",
        "max-keys": "1000",
        prefix,
        "continuation-token": continuationToken,
      },
    });
    const xml = await response.text();
    const pageKeys = extractAllXmlTags(xml, "Key");
    keys.push(...pageKeys);
    pages++;
    if (pages % 10 === 0) {
      console.error(`Listed ${keys.length} objects (${pages} pages)...`);
    }
    const truncated = extractXmlTag(xml, "IsTruncated") === "true";
    if (!truncated) break;
    continuationToken = extractXmlTag(xml, "NextContinuationToken");
    if (!continuationToken) {
      throw new Error("ListObjectsV2 returned IsTruncated=true without NextContinuationToken");
    }
  }
  return keys;
}

function checkVipsAvailable() {
  return new Promise((resolve, reject) => {
    execFile("vipsthumbnail", ["--version"], (error) => {
      if (error) {
        reject(
          new Error(
            "vipsthumbnail not found on PATH. Run via: nix shell nixpkgs#vips --command node packages/queue/scripts/backfill-image-variant.mjs ..."
          )
        );
        return;
      }
      resolve();
    });
  });
}

function resizeWebp(inputBuffer) {
  return new Promise((resolve, reject) => {
    const sizeArg = args.fit === "scale-down" ? `${width}x${height}>` : `${width}x${height}`;
    const vipsArgs = [
      "stdin",
      "-s",
      sizeArg,
      ...(args.fit === "cover" ? ["--smartcrop=centre"] : []),
      "--path",
      `.webp[Q=${quality},strip]`,
    ];
    const child = spawn("vipsthumbnail", vipsArgs, { stdio: ["pipe", "pipe", "pipe"] });
    const stdout = [];
    const stderr = [];
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(
          new Error(`vipsthumbnail exited ${code}: ${Buffer.concat(stderr).toString("utf8")}`)
        );
        return;
      }
      resolve(Buffer.concat(stdout));
    });
    child.stdin.on("error", () => {});
    child.stdin.end(inputBuffer);
  });
}

const SOURCE_PRIORITY = ["full", "md", "sm"];

function planBackfill(allKeys) {
  const existingTarget = new Set();
  const bestSource = new Map();
  const targetSuffix = `_${args.suffix}.webp`;
  const sourcePattern = /^(.+)_(full|md|sm)\.webp$/;

  for (const key of allKeys) {
    if (key.endsWith(targetSuffix)) {
      existingTarget.add(key.slice(0, -targetSuffix.length));
      continue;
    }
    const match = sourcePattern.exec(key);
    if (!match) continue;
    const [, basePath, variant] = match;
    const current = bestSource.get(basePath);
    if (!current || SOURCE_PRIORITY.indexOf(variant) < SOURCE_PRIORITY.indexOf(current.variant)) {
      bestSource.set(basePath, { key, variant });
    }
  }

  const jobs = [];
  let skipped = 0;
  for (const [basePath, source] of bestSource.entries()) {
    if (!args.overwrite && existingTarget.has(basePath)) {
      skipped++;
      continue;
    }
    jobs.push({
      sourceKey: source.key,
      targetKey: `${basePath}${targetSuffix}`,
    });
  }
  jobs.sort((a, b) => (a.targetKey < b.targetKey ? -1 : a.targetKey > b.targetKey ? 1 : 0));
  return {
    totalImages: bestSource.size,
    skipped,
    jobs: limit === null ? jobs : jobs.slice(0, limit),
    totalMissing: jobs.length,
  };
}

async function runPool(items, workerCount, fn) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(workerCount, items.length) }, async () => {
    for (;;) {
      const index = cursor++;
      if (index >= items.length) return;
      await fn(items[index], index);
    }
  });
  await Promise.all(workers);
}

async function main() {
  if (!args["dry-run"]) await checkVipsAvailable();

  const startedAt = Date.now();
  console.error(
    `Scanning bucket=${args.bucket} prefix=${args.prefix} target=_${args.suffix}.webp (${width}x${height}, fit=${args.fit}, Q=${quality})...`
  );
  const allKeys = await listAllKeys(args.prefix);
  const plan = planBackfill(allKeys);

  console.error(
    `Found ${allKeys.length} objects (${plan.totalImages} pack images): ${plan.skipped} already have _${args.suffix}.webp, ${plan.totalMissing} missing${limit !== null ? `, capped at ${plan.jobs.length} (--limit)` : ""}.`
  );

  if (args["dry-run"] || plan.jobs.length === 0) {
    if (args["dry-run"] && plan.jobs.length > 0) {
      console.error("Sample jobs:");
      for (const job of plan.jobs.slice(0, 5)) {
        console.error(`  ${job.sourceKey} -> ${job.targetKey}`);
      }
    }
    return;
  }

  let done = 0;
  let totalBytes = 0;
  const failures = [];

  await runPool(plan.jobs, concurrency, async (job) => {
    try {
      const res = await s3Request({ method: "GET", key: job.sourceKey });
      const raw = Buffer.from(await res.arrayBuffer());
      const resized = await resizeWebp(raw);
      await s3Request({
        method: "PUT",
        key: job.targetKey,
        headers: {
          "content-type": CONTENT_TYPE,
          "cache-control": CACHE_CONTROL,
        },
        body: resized,
      });
      totalBytes += resized.byteLength;
    } catch (error) {
      failures.push({ job, error: error instanceof Error ? error.message : String(error) });
      console.error(`FAILED ${job.targetKey}: ${error instanceof Error ? error.message : error}`);
    } finally {
      done++;
      if (done % 100 === 0 || done === plan.jobs.length) {
        const elapsedSec = Math.max(0.001, (Date.now() - startedAt) / 1000);
        const rate = (done / elapsedSec).toFixed(1);
        console.error(
          `Progress: ${done}/${plan.jobs.length} (${failures.length} failed, ${rate} img/s, ${(totalBytes / 1024 / 1024).toFixed(1)} MiB written)`
        );
      }
    }
  });

  if (failures.length > 0) {
    console.error(`${failures.length} images failed; re-run the same command to retry them.`);
    process.exitCode = 1;
  } else {
    console.error(`Done. Wrote ${plan.jobs.length} _${args.suffix}.webp objects.`);
  }
}

await main();
