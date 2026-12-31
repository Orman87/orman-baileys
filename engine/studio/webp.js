// Small WebP (RIFF) helpers for stickers. No dependencies.
import { createHash, randomBytes } from "crypto";
import { promises as fs } from "fs";
import { Boom } from "@hapi/boom";

/** `{ width, height, isAnimated }` from a WebP header, or undefined */
export const readWebpInfo = (buffer) => {
  if (buffer.length < 30 ||
    buffer.toString("ascii", 0, 4) !== "RIFF" ||
    buffer.toString("ascii", 8, 12) !== "WEBP") return undefined;
  const type = buffer.toString("ascii", 12, 16);
  if (type === "VP8X") {
    return { width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3), isAnimated: (buffer[20] & 2) !== 0 };
  }
  if (type === "VP8 ") {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff, isAnimated: false };
  }
  if (type === "VP8L") {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, isAnimated: false };
  }
  return undefined;
};

export const readWebpFileInfo = async (path) => {
  const file = await fs.open(path, "r");
  try {
    const head = Buffer.alloc(64);
    const { bytesRead } = await file.read(head, 0, head.length, 0);
    return readWebpInfo(head.subarray(0, bytesRead));
  } finally {
    await file.close();
  }
};

const readChunks = (buffer) => {
  const chunks = [];
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const id = buffer.toString("ascii", offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    chunks.push({ id, data: buffer.subarray(offset + 8, offset + 8 + size) });
    offset += 8 + size + (size % 2);
  }
  return chunks;
};

const writeChunk = ({ id, data }) => {
  const head = Buffer.alloc(8);
  head.write(id, 0, "ascii");
  head.writeUInt32LE(data.length, 4);
  return Buffer.concat(data.length % 2 ? [head, data, Buffer.alloc(1)] : [head, data]);
};

const writeWebp = (chunks) => {
  const body = Buffer.concat(chunks.map(writeChunk));
  const head = Buffer.alloc(12);
  head.write("RIFF", 0, "ascii");
  head.writeUInt32LE(body.length + 4, 4);
  head.write("WEBP", 8, "ascii");
  return Buffer.concat([head, body]);
};

const readStickerMetadata = (exif) => {
  const text = exif?.data.toString("utf8") || "";
  const start = text.indexOf('{"');
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) return {};
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return {};
  }
};

/** TIFF block with one entry: tag 0x5741 ("WA") holding the sticker JSON */
const writeExif = (metadata) => {
  const json = Buffer.from(JSON.stringify(metadata));
  const head = Buffer.alloc(22);
  head.write("MM", 0, "ascii");
  head.writeUInt16BE(42, 2);
  head.writeUInt32BE(8, 4);
  head.writeUInt16BE(1, 8);
  head.writeUInt16BE(0x5741, 10);
  head.writeUInt16BE(7, 12);
  head.writeUInt32BE(json.length, 14);
  head.writeUInt32BE(22, 18);
  return Buffer.concat([head, json]);
};

/** Wrap a still picture as a one-frame animation */
const toOneFrame = (chunks, { width, height }) => {
  const picture = chunks.filter((c) => ["ALPH", "VP8 ", "VP8L"].includes(c.id));
  const frame = Buffer.alloc(16);
  frame.writeUIntLE(width - 1, 6, 3);
  frame.writeUIntLE(height - 1, 9, 3);
  frame.writeUIntLE(1000, 12, 3);
  frame[15] = 0x02; // do not blend
  return [
    ...chunks.filter((c) => c.id === "ICCP"),
    { id: "ANIM", data: Buffer.alloc(6) },
    { id: "ANMF", data: Buffer.concat([frame, ...picture.map(writeChunk)]) },
  ];
};

/**
 * WhatsApp ties a sound sticker to its audio: the picture is an animated WebP
 * whose metadata holds `sound-sha256`, the hash of the Ogg/Opus file.
 */
export const tagSoundSticker = (buffer, audio) => {
  const info = readWebpInfo(buffer);
  if (!info) throw new Boom("the sticker is not a valid WebP", { statusCode: 400 });
  let chunks = readChunks(buffer);
  const metadata = {
    "sticker-pack-id": randomBytes(16).toString("hex"),
    emojis: ["🔊"],
    ...readStickerMetadata(chunks.find((c) => c.id === "EXIF")),
    "sound-sha256": createHash("sha256").update(audio).digest("base64"),
  };
  let flags = chunks.find((c) => c.id === "VP8X")?.data[0] || 0;
  const hasAlpha = chunks.some((c) => c.id === "ALPH" ||
    (c.id === "VP8L" && (c.data.readUInt32LE(1) >>> 28) & 1));
  if (hasAlpha) flags |= 0x10;
  const xmp = chunks.filter((c) => c.id === "XMP ");
  chunks = chunks.filter((c) => !["VP8X", "EXIF", "XMP "].includes(c.id));
  if (!info.isAnimated) chunks = toOneFrame(chunks, info);
  const header = Buffer.alloc(10);
  header[0] = flags | 0x02 | 0x08; // animation, EXIF
  header.writeUIntLE(info.width - 1, 4, 3);
  header.writeUIntLE(info.height - 1, 7, 3);
  return writeWebp([
    { id: "VP8X", data: header },
    ...chunks,
    { id: "EXIF", data: writeExif(metadata) },
    ...xmp,
  ]);
};
