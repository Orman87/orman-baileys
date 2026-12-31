/**
 * Absolute path of a VoIP WASM file (`loader.js`, `worker-modules.js` or
 * `whatsapp.wasm`) inside a resources folder. Looks in `<root>/wasm/` first,
 * then in the pre-1.1.18 `<root>/assets/wasm/`.
 */
export declare const wasmFile: (root: string, name: string) => string;
