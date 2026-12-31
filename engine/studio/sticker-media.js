// Turn images / videos / audio into WhatsApp sticker media. Needs `ffmpeg` on PATH.
import { execFile } from "child_process";
import { promises as fs } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { Boom } from "@hapi/boom";
import { getStream, toBuffer } from "../messaging/media.js";
import { readWebpInfo } from "./webp.js";

export const MAX_STICKER_SECONDS = 10;
const MAX_ANIMATED_BYTES = 500 * 1024;
const MAX_STILL_BYTES = 100 * 1024;

const ffmpeg = (args) =>
  new Promise((resolve, reject) => {
    execFile("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args],
      { timeout: 120_000 }, (err, _out, stderr) => {
        if (!err) return resolve();
        const reason = err.code === "ENOENT"
          ? "ffmpeg is not installed"
          : String(stderr || err.message).trim().slice(-500);
        reject(new Boom(`ffmpeg failed: ${reason}`, { statusCode: 500 }));
      });
  });

const withInput = async (media, options, run) => {
  const dir = await fs.mkdtemp(join(tmpdir(), "stk-"));
  try {
    const { stream } = await getStream(media, options);
    const input = join(dir, "input");
    await fs.writeFile(input, await toBuffer(stream));
    return await run(input, dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
};

const clampSeconds = (value) =>
  Math.min(Math.max(Number(value) || 5, 0.5), MAX_STICKER_SECONDS);

/** True for a single mono Opus stream that can be sent without re-encoding */
export const isCleanOpus = (buffer) => {
  if (buffer.toString("ascii", 0, 4) !== "OggS" ||
    buffer.toString("ascii", 28, 36) !== "OpusHead" || buffer[37] !== 1) return false;
  let streams = 0;
  for (let offset = 0; offset + 27 <= buffer.length && buffer.toString("ascii", offset, offset + 4) === "OggS";) {
    if (buffer[offset + 5] & 2) streams++;
    const segments = buffer[offset + 26];
    let size = 27 + segments;
    for (let i = 0; i < segments; i++) size += buffer[offset + 27 + i];
    offset += size;
  }
  return streams === 1 && !buffer.includes("METADATA_BLOCK_PICTURE");
};

/** Duration of an Ogg/Opus buffer, read from the last page's granule position */
export const getOggOpusSeconds = (buffer) => {
  const page = buffer.lastIndexOf("OggS");
  if (page < 0 || page + 14 > buffer.length) return 0;
  const head = buffer.indexOf("OpusHead");
  const preSkip = head >= 0 ? buffer.readUInt16LE(head + 10) : 0;
  return Math.max(0, (Number(buffer.readBigUInt64LE(page + 6)) - preSkip) / 48000);
};

/** Any audio, or the sound of a video, as mono Ogg/Opus */
export const toStickerAudio = (media, { start = 0, seconds = MAX_STICKER_SECONDS, ...options } = {}) =>
  withInput(media, options, async (input, dir) => {
    const output = join(dir, "audio.ogg");
    try {
      await ffmpeg(["-ss", String(Number(start) || 0), "-i", input,
        "-t", String(clampSeconds(seconds)), "-map", "0:a:0", "-vn", "-map_metadata", "-1",
        "-ac", "1", "-ar", "48000", "-c:a", "libopus", "-b:a", "32k", output]);
    } catch (error) {
      if (/matches no streams/.test(error.message)) {
        throw new Boom("that file has no sound", { statusCode: 400 });
      }
      throw error;
    }
    return fs.readFile(output);
  });

/** Image, GIF or video as a 512x512 WebP sticker */
export const toSticker = (media, { animated, start = 0, seconds = 5, ...options } = {}) =>
  withInput(media, options, async (input, dir) => {
    const head = (await fs.readFile(input)).subarray(0, 32);
    if (readWebpInfo(head) || head.toString("ascii", 8, 12) === "WEBP") {
      // ffmpeg cannot decode animated WebP, and a WebP is already a sticker
      return fs.readFile(input);
    }
    const isStill =
      animated === false ||
      (head[0] === 0xff && head[1] === 0xd8) ||
      head.toString("ascii", 1, 4) === "PNG";
    const output = join(dir, "sticker.webp");
    const size = "scale=512:512:force_original_aspect_ratio=decrease," +
      "format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0";
    if (isStill) {
      let result;
      for (const quality of [80, 60, 40, 20, 5]) {
        await ffmpeg(["-i", input, "-vf", size, "-frames:v", "1", "-c:v", "libwebp",
          "-quality", String(quality), output]);
        result = await fs.readFile(output);
        if (result.length <= MAX_STILL_BYTES) break;
      }
      return result;
    }
    // lower quality and frame rate until the file is small enough
    for (const [fps, quality] of [[15, 60], [12, 45], [10, 30], [8, 20], [6, 10]]) {
      await ffmpeg(["-ss", String(Number(start) || 0), "-i", input,
        "-t", String(clampSeconds(seconds)), "-an", "-vf", `fps=${fps},${size}`,
        "-c:v", "libwebp_anim", "-quality", String(quality), "-compression_level", "4",
        "-loop", "0", output]);
      const result = await fs.readFile(output);
      if (result.length <= MAX_ANIMATED_BYTES) return result;
    }
    throw new Boom("sticker is still too large, use a shorter clip", { statusCode: 413 });
  });

/** A video (with sound) as `{ sticker, stickerAudio }`, ready for sendMessage */
export const videoToSoundSticker = async (video, { start = 0, seconds = 5, ...options } = {}) =>
  withInput(video, options, async (input) => {
    const source = { url: input };
    const sticker = await toSticker(source, { start, seconds, animated: true });
    const stickerAudio = await toStickerAudio(source, { start, seconds });
    return { sticker, stickerAudio };
  });
