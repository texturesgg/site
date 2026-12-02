import { DatSafetyClassification, formatSafetyDetail, type ModSafetyStatus } from "@vgskins/shared";

/** Result of scanning a local `.dat` file in the browser via `@vgskins/dat-parser`. */
export type DatScanResult =
  | { valid: false; error: string }
  | { valid: true; safety: DatSafetyClassification };

type DatParserWasm = Awaited<ReturnType<(typeof import("@vgskins/dat-parser"))["default"]>>;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

let wasmPromise: Promise<DatParserWasm> | null = null;
// The WASM module keeps its input/target/message buffers in module globals, so
// scans run one at a time on a single chain.
let scanQueue: Promise<unknown> = Promise.resolve();

function loadDatParser(): Promise<DatParserWasm> {
  if (!wasmPromise) {
    wasmPromise = import("@vgskins/dat-parser")
      .then((mod) => mod.default())
      .catch((error) => {
        wasmPromise = null;
        throw error;
      });
  }
  return wasmPromise;
}

function classifyBytesSync(
  wasm: DatParserWasm,
  bytes: Uint8Array,
  expectedFileName: string | null | undefined
): DatScanResult {
  const inputPtr = wasm.input_buffer(bytes.byteLength);
  new Uint8Array(wasm.memory.buffer, inputPtr, bytes.byteLength).set(bytes);

  if (expectedFileName) {
    const encoded = textEncoder.encode(expectedFileName);
    const namePtr = wasm.target_name_buffer(encoded.byteLength);
    new Uint8Array(wasm.memory.buffer, namePtr, encoded.byteLength).set(encoded);
  } else {
    wasm.target_name_buffer(0);
  }

  const ok = wasm.classify_input() !== 0;
  const msgLen = wasm.message_len();
  const msgPtr = wasm.message_ptr();
  const message = textDecoder.decode(new Uint8Array(wasm.memory.buffer, msgPtr, msgLen));

  if (!ok) {
    return { valid: false, error: message || "File is not a valid DAT archive" };
  }

  const safety = DatSafetyClassification.parse(JSON.parse(message));
  return { valid: true, safety };
}

/** Validate and MEP-1 classify raw `.dat` bytes using the bundled WASM module. */
export function scanDatBytes(
  bytes: Uint8Array,
  expectedFileName?: string | null
): Promise<DatScanResult> {
  const task = scanQueue.then(async (): Promise<DatScanResult> => {
    try {
      const wasm = await loadDatParser();
      return classifyBytesSync(wasm, bytes, expectedFileName);
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) {
        wasmPromise = null;
        return { valid: false, error: "File could not be parsed as a valid DAT archive" };
      }
      throw error;
    }
  });
  scanQueue = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

/** Read a dropped `.dat` `File` and classify it with MEP-1 in the browser. */
export async function scanDatFile(
  file: File,
  expectedFileName?: string | null
): Promise<DatScanResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return scanDatBytes(bytes, expectedFileName);
}

export interface SafetyModSummaryInput {
  id: string;
  fileName: string;
  safetyStatus: ModSafetyStatus | null | undefined;
  safetyReason: string | null | undefined;
  safetyPath: string | null | undefined;
}

export interface GameplayModFinding {
  id: string;
  fileName: string;
  detail: string | null;
}

export interface PackSafetySummary {
  kind: "gameplay" | "cosmetic" | "unclassified" | "none";
  gameplayMods: GameplayModFinding[];
  cosmeticCount: number;
  unclassifiedCount: number;
}

/** Aggregate per-mod MEP-1 classifications into a pack-level summary for UI surfaces. */
export function summarizePackSafety(mods: readonly SafetyModSummaryInput[]): PackSafetySummary {
  const gameplayMods: GameplayModFinding[] = [];
  let cosmeticCount = 0;
  let unclassifiedCount = 0;

  for (const mod of mods) {
    if (mod.safetyStatus === "gameplay") {
      gameplayMods.push({
        id: mod.id,
        fileName: mod.fileName,
        detail: formatSafetyDetail(mod.safetyReason, mod.safetyPath),
      });
    } else if (mod.safetyStatus === "cosmetic") {
      cosmeticCount++;
    } else if (mod.safetyStatus === "unclassified") {
      unclassifiedCount++;
    }
  }

  if (gameplayMods.length > 0) {
    return { kind: "gameplay", gameplayMods, cosmeticCount, unclassifiedCount };
  }
  if (mods.length > 0 && cosmeticCount === mods.length) {
    return { kind: "cosmetic", gameplayMods, cosmeticCount, unclassifiedCount };
  }
  if (unclassifiedCount > 0 || cosmeticCount > 0) {
    return { kind: "unclassified", gameplayMods, cosmeticCount, unclassifiedCount };
  }
  return { kind: "none", gameplayMods, cosmeticCount, unclassifiedCount };
}
