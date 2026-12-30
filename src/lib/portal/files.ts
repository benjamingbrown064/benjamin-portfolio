// What may be sent in the client area, and the check that a file really is what its name says
// (docs/client-portal.md, "Files"). The bucket also refuses anything not on the list, or over 50 MB.

export const TYPES: Record<string, { mime: string; label: string; kind: "doc" | "sheet" | "img" | "film" }> = {
  pdf: { mime: "application/pdf", label: "PDF", kind: "doc" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", label: "DOCX", kind: "doc" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", label: "XLSX", kind: "sheet" },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", label: "PPTX", kind: "doc" },
  csv: { mime: "text/csv", label: "CSV", kind: "sheet" },
  txt: { mime: "text/plain", label: "TXT", kind: "doc" },
  png: { mime: "image/png", label: "PNG", kind: "img" },
  jpg: { mime: "image/jpeg", label: "JPG", kind: "img" },
  jpeg: { mime: "image/jpeg", label: "JPG", kind: "img" },
  webp: { mime: "image/webp", label: "WEBP", kind: "img" },
  mp4: { mime: "video/mp4", label: "MP4", kind: "film" },
  mov: { mime: "video/quicktime", label: "MOV", kind: "film" },
};

export function typeOf(name: string): (typeof TYPES)[string] | null {
  const ext = name.toLowerCase().match(/\.([a-z0-9]{1,5})$/)?.[1] ?? "";
  return TYPES[ext] ?? null;
}

export function labelOf(mime: string): { label: string; kind: string } {
  const t = Object.values(TYPES).find((x) => x.mime === mime);
  return t ? { label: t.label, kind: t.kind } : { label: "FILE", kind: "doc" };
}

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);
const ascii = (b: Uint8Array, from: number, to: number) => Buffer.from(b.subarray(from, to)).toString("latin1");

/** Office files are zip archives; the central directory at the end names what is inside. */
function zipHas(head: Uint8Array, tail: Uint8Array, folder: string): boolean {
  if (!starts(head, [0x50, 0x4b, 0x03, 0x04])) return false;
  const names = ascii(tail, 0, tail.length) + ascii(head, 0, head.length);
  return names.includes("[Content_Types].xml") && names.includes(folder);
}

function plainText(head: Uint8Array): boolean {
  if (head.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(head.length === 65536 ? head.subarray(0, 65532) : head);
    return true;
  } catch {
    return false;
  }
}

/** True when the first and last bytes match the declared type. */
export function contentMatches(mime: string, head: Uint8Array, tail: Uint8Array): boolean {
  switch (mime) {
    case "application/pdf":
      return ascii(head, 0, 1024).includes("%PDF-");
    case "image/png":
      return starts(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "image/jpeg":
      return starts(head, [0xff, 0xd8, 0xff]);
    case "image/webp":
      return ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP";
    case "video/mp4":
      return ascii(head, 4, 8) === "ftyp";
    case "video/quicktime":
      return ["ftyp", "moov", "mdat", "wide", "free", "skip", "pnot"].includes(ascii(head, 4, 8));
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return zipHas(head, tail, "word/");
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
      return zipHas(head, tail, "xl/");
    case "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      return zipHas(head, tail, "ppt/");
    case "text/csv":
    case "text/plain":
      return plainText(head);
    default:
      return false;
  }
}

/** The virus scanner goes here. NOT CONNECTED in stage 1: it says so, and the studio shows every file as "not virus
 *  scanned". A scanner must be chosen and connected before the first real client (docs/client-portal.md). */
export async function virusScan(path: string): Promise<{ scanned: false } | { scanned: true; clean: boolean }> {
  void path;
  return { scanned: false };
}

export function size(n: number): string {
  return n >= 1048576 ? `${(n / 1048576).toFixed(n >= 10485760 ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}
