// orman-baileys · config/identity
// Who this build is. Plain metadata: nothing in the protocol layer reads it.
import { readFileSync } from 'node:fs';

// Used only when package.json cannot be read (for example inside a bundle).
const FALLBACK_VERSION = '1.2.0';

const readPackageVersion = () => {
    try {
        const raw = readFileSync(new URL('../../package.json', import.meta.url), 'utf8');
        const { version } = JSON.parse(raw);
        return typeof version === 'string' && version.length > 0 ? version : FALLBACK_VERSION;
    }
    catch {
        return FALLBACK_VERSION;
    }
};

export const ORMAN_VERSION = readPackageVersion();

export const ORMAN = Object.freeze({
    name: 'orman-baileys',
    version: ORMAN_VERSION,
    tagline: 'Modded Baileys for Node.js',
    license: 'MIT',
    author: 'Orman',
    install: 'npm i orman-baileys'
});
