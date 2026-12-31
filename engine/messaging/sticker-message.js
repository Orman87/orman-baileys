// Sound stickers and sticker reactions
import { Boom } from "@hapi/boom";
import { proto } from "../../schema/index.js";
import { isJidBroadcast, isJidGroup, isJidNewsletter } from "../wire/binary/index.js";
import { getOggOpusSeconds, isCleanOpus, toSticker, toStickerAudio, MAX_STICKER_SECONDS } from "../studio/sticker-media.js";
import { readWebpInfo, tagSoundSticker } from "../studio/webp.js";
import { downloadContentFromMessage, getStream, toBuffer } from "./media.js";

const MAX_SOUND_STICKER_BYTES = 1_000_000;

/** Media that is already on WhatsApp's servers, e.g. from a received message */
const isUploaded = (value) => !!value?.mediaKey && !!value?.directPath;

const readMedia = async (media, type, options) => {
  if (isUploaded(media)) {
    return toBuffer(await downloadContentFromMessage(media, type, { options: options.options }));
  }
  const { stream } = await getStream(media, options.options);
  return toBuffer(stream);
};

const assertNotChannel = (jid) => {
  if (jid && isJidNewsletter(jid)) {
    throw new Boom("sound stickers cannot be sent to channels", { statusCode: 400 });
  }
};

/** Send a received sticker again without uploading it a second time */
const reuseSticker = (sticker, options) => {
  const copy = proto.Message.StickerMessage.decode(
    proto.Message.StickerMessage.encode(sticker).finish());
  delete copy.contextInfo;
  copy.stickerSentTs = Date.now();
  if (copy.audioMessage) assertNotChannel(options.jid);
  return copy;
};

export const buildSticker = async (content, options, prepareMedia) => {
  const { sticker, stickerAudio, ...rest } = content;
  if (!stickerAudio) {
    if (isUploaded(sticker)) return reuseSticker(sticker, options);
    // passed through untouched, so the media cache keeps working
    return (await prepareMedia({ ...rest, sticker }, options)).stickerMessage;
  }

  assertNotChannel(options.jid);
  let audio = await readMedia(stickerAudio, "audio", options);
  const given = isCleanOpus(audio) ? getOggOpusSeconds(audio) : 0;
  if (!given || given > MAX_STICKER_SECONDS + 0.1) {
    audio = await toStickerAudio(audio);
  }
  let picture = await readMedia(sticker, "sticker", options);
  if (!readWebpInfo(picture)) picture = await toSticker(picture);
  picture = tagSoundSticker(picture, audio);
  if (picture.length > MAX_SOUND_STICKER_BYTES || audio.length > MAX_SOUND_STICKER_BYTES) {
    throw new Boom("a sound sticker needs a picture and a sound under 1 MB each", { statusCode: 413 });
  }

  const { width, height, ...extra } = rest;
  const { stickerMessage } = await prepareMedia({ ...extra, isAnimated: undefined, sticker: picture }, options);
  const { audioMessage } = await prepareMedia({
    audio,
    mimetype: "audio/ogg; codecs=opus",
    ptt: false,
    seconds: Math.max(1, Math.round(getOggOpusSeconds(audio))),
  }, options);
  stickerMessage.audioMessage = audioMessage;
  stickerMessage.premium = 0;
  stickerMessage.emojis = stickerMessage.emojis || "🔊";
  return stickerMessage;
};

/** WhatsApp carries a sound sticker inside an `audioStickerMessage` wrapper */
export const wrapSoundSticker = (message) => {
  if (!message.stickerMessage?.audioMessage) return message;
  const { stickerMessage, messageContextInfo, ...rest } = message;
  return {
    ...rest,
    audioStickerMessage: { message: { stickerMessage } },
    ...(messageContextInfo ? { messageContextInfo } : {}),
  };
};

export const stickerReactionContext = (key, jid) => {
  if (!key?.id) {
    throw new Boom("a sticker reaction needs the key of the message", { statusCode: 400 });
  }
  const chat = jid || key.remoteJid;
  if (chat && (isJidNewsletter(chat) || isJidBroadcast(chat))) {
    throw new Boom("sticker reactions work in chats and groups only", { statusCode: 400 });
  }
  if (chat && isJidGroup(chat) && !key.fromMe && !key.participant) {
    throw new Boom("a group sticker reaction needs key.participant", { statusCode: 400 });
  }
  return {
    messageAssociation: {
      associationType: proto.MessageAssociation.AssociationType.STICKER_ANNOTATION,
      parentMessageKey: {
        remoteJid: key.remoteJid,
        fromMe: !!key.fromMe,
        id: key.id,
        participant: key.participant || undefined,
      },
    },
  };
};

const unwrap = (message) => {
  let content = message;
  for (let i = 0; i < 5 && content; i++) {
    const wrapper = content.ephemeralMessage || content.audioStickerMessage;
    if (!wrapper) break;
    content = { messageContextInfo: content.messageContextInfo, ...wrapper.message };
  }
  return content;
};

/** The link from a sticker reaction to the message it reacts to */
export const getStickerAssociation = (message) => {
  const association =
    message?.messageContextInfo?.messageAssociation ||
    message?.ephemeralMessage?.message?.messageContextInfo?.messageAssociation;
  const { STICKER_ANNOTATION } = proto.MessageAssociation.AssociationType;
  return association?.associationType === STICKER_ANNOTATION ? association : undefined;
};

/** `{ sticker, key }` when a message is a sticker reaction, else undefined */
export const getStickerReaction = (message) => {
  const association = getStickerAssociation(message);
  const sticker = unwrap(message)?.stickerMessage;
  return association && sticker ? { sticker, key: association.parentMessageKey } : undefined;
};

/** `{ sticker, audio }` when a message is a sticker with sound, else undefined */
export const getSoundSticker = (message) => {
  const sticker = unwrap(message)?.stickerMessage;
  return sticker?.audioMessage ? { sticker, audio: sticker.audioMessage } : undefined;
};
