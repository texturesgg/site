import { expect, it } from "vitest";
import { validateAndClassifyDat, validateDat } from "./dat-validator";

/** Build a minimal valid HSD DAT archive with one named root and 64 zero data bytes. */
function minimalDat(rootName: string): Uint8Array<ArrayBuffer> {
  const nameBytes = new TextEncoder().encode(`${rootName}\0`);
  const dataSize = 64;
  const totalSize = 0x20 + dataSize + 8 + nameBytes.byteLength;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  view.setUint32(0x00, totalSize, false);
  view.setUint32(0x04, dataSize, false);
  view.setUint32(0x08, 0, false); // 0 relocations
  view.setUint32(0x0c, 1, false); // 1 public root
  view.setUint32(0x10, 0, false); // 0 externs
  // Root table entry at 0x20 + dataSize: (data_offset=0, string_offset=0)
  view.setUint32(0x20 + dataSize, 0, false);
  view.setUint32(0x20 + dataSize + 4, 0, false);
  out.set(nameBytes, 0x20 + dataSize + 8);
  return out;
}

// The queue instantiates the parser itself instead of through wasm-bindgen's
// glue; this runs the real module, so an ABI change on a wasm-bindgen bump
// fails here rather than in production.
it("the parser reports why bytes that are not a DAT are invalid", async () => {
  const bytes = new TextEncoder().encode("not a DAT file");
  const body = new Blob([bytes]).stream();
  await expect(validateDat(body, bytes.byteLength)).resolves.toEqual(expect.any(String));
});

it("classifies a valid DAT against a known Melee target fingerprint", async () => {
  const bytes = minimalDat("custom_unknown_joint");
  const matched = await validateAndClassifyDat(
    new Blob([bytes]).stream(),
    bytes.byteLength,
    "PlFxNr.dat"
  );
  expect(matched).toEqual({
    valid: true,
    safety: {
      status: "gameplay",
      reason: "roots",
      path: null,
      matchedFile: "plfxnr",
    },
  });

  const unmatched = await validateAndClassifyDat(
    new Blob([bytes]).stream(),
    bytes.byteLength,
    null
  );
  expect(unmatched).toEqual({
    valid: true,
    safety: {
      status: "unclassified",
      reason: null,
      path: null,
      matchedFile: null,
    },
  });
});
