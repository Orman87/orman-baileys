import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { wasmFile } from '../engine/voice/wasm-files.js';

const withFolder = (files, fn) => {
    const root = mkdtempSync(path.join(tmpdir(), 'orman-voice-'));
    try {
        for (const rel of files) {
            const target = path.join(root, rel);
            mkdirSync(path.dirname(target), { recursive: true });
            writeFileSync(target, '');
        }
        return fn(root);
    }
    finally {
        rmSync(root, { recursive: true, force: true });
    }
};

test('wasmFile finds the files in <root>/wasm', () => {
    withFolder(['wasm/loader.js', 'wasm/whatsapp.wasm'], (root) => {
        assert.equal(wasmFile(root, 'loader.js'), path.join(root, 'wasm', 'loader.js'));
        assert.equal(wasmFile(root, 'whatsapp.wasm'), path.join(root, 'wasm', 'whatsapp.wasm'));
    });
});

test('wasmFile still finds the pre-1.1.18 <root>/assets/wasm layout', () => {
    withFolder(['assets/wasm/loader.js', 'assets/wasm/worker-modules.js', 'assets/wasm/whatsapp.wasm'], (root) => {
        for (const name of ['loader.js', 'worker-modules.js', 'whatsapp.wasm']) {
            assert.equal(wasmFile(root, name), path.join(root, 'assets', 'wasm', name));
        }
    });
});

test('wasmFile prefers <root>/wasm when both layouts have the file', () => {
    withFolder(['wasm/loader.js', 'assets/wasm/loader.js'], (root) => {
        assert.equal(wasmFile(root, 'loader.js'), path.join(root, 'wasm', 'loader.js'));
    });
});

test('wasmFile points at <root>/wasm when neither layout has the file', () => {
    withFolder([], (root) => {
        assert.equal(wasmFile(root, 'whatsapp.wasm'), path.join(root, 'wasm', 'whatsapp.wasm'));
    });
});

test('the voice files that ship in this package sit next to the engines', () => {
    const voice = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'engine', 'voice');
    for (const name of ['loader.js', 'worker-modules.js', 'whatsapp.wasm']) {
        assert.ok(existsSync(wasmFile(voice, name)), `${name} is missing from engine/voice/wasm`);
        assert.equal(wasmFile(voice, name), path.join(voice, 'wasm', name));
    }
});
