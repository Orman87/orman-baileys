// orman-baileys · voice/wasm-files
import * as fs from "node:fs";
import * as path from "node:path";
/**
 * Absolute path of one of the VoIP WASM files (`loader.js`, `worker-modules.js`
 * or `whatsapp.wasm`) inside a resources folder.
 *
 * They live in `<root>/wasm/` here. Releases before 1.1.18 kept them in
 * `<root>/assets/wasm/`, so a custom `resourcesPath` that still uses that layout
 * keeps working: the old location is used only when the file is not in the new
 * one. When neither has it, the new location is returned, so a "not found"
 * message names the folder this package expects.
 */
export const wasmFile = (root, name) => {
    const current = path.join(root, "wasm", name);
    if (fs.existsSync(current))
        return current;
    const legacy = path.join(root, "assets", "wasm", name);
    return fs.existsSync(legacy) ? legacy : current;
};
