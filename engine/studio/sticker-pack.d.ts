import type { StickerPackContent } from '../typings/message.js';
export type MakeStickerPackOptions = StickerPackContent & {
  contextInfo?: any;
};
export declare const makeStickerPack: (
  options?: MakeStickerPackOptions,
) => {
  stickerPack: StickerPackContent;
  contextInfo?: any;
};
