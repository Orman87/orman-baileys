import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as orman from '../engine/index.js';
import { getBanner, printBanner } from '../engine/config/banner.js';
import { makeMcpServer } from '../engine/bridge/mcp.js';

const ANSI = /\x1b\[[0-9;]*m/g;
const strip = (s) => s.replace(ANSI, '');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const withEnv = (vars, fn) => {
    const saved = {};
    for (const key of Object.keys(vars)) {
        saved[key] = process.env[key];
        if (vars[key] === undefined)
            delete process.env[key];
        else
            process.env[key] = vars[key];
    }
    try {
        return fn();
    }
    finally {
        for (const key of Object.keys(saved)) {
            if (saved[key] === undefined)
                delete process.env[key];
            else
                process.env[key] = saved[key];
        }
    }
};
const tty = (depth, columns = 80) => ({ isTTY: true, columns, getColorDepth: () => depth, write() { } });

test('Orman identity matches package.json and is frozen', () => {
    assert.equal(orman.ORMAN.name, 'orman-baileys');
    assert.equal(orman.ORMAN_VERSION, pkg.version);
    assert.equal(orman.ORMAN.version, pkg.version);
    assert.equal(pkg.name, orman.ORMAN.name);
    assert.ok(Object.isFrozen(orman.ORMAN));
});

test('makeOrmanSocket is the same function as makeWASocket and the default export', () => {
    assert.equal(orman.makeOrmanSocket, orman.makeWASocket);
    assert.equal(orman.default, orman.makeWASocket);
});

test('Browsers.orman is an opt-in preset and the default browser is unchanged', () => {
    assert.deepEqual(orman.Browsers.orman('Chrome'), ['Orman-Baileys', 'Chrome', '1.0.0']);
    assert.deepEqual(orman.DEFAULT_CONNECTION_CONFIG.browser, orman.Browsers.macOS('Chrome'));
});

test('the MCP server reports the package name and version, and still accepts overrides', async () => {
    const sock = { ev: { on() { }, off() { } } };
    const initialize = (server) => server.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
    const { result } = await initialize(makeMcpServer(sock));
    assert.deepEqual(result.serverInfo, { name: 'orman-baileys', version: pkg.version });
    const custom = await initialize(makeMcpServer(sock, { serverInfo: { name: 'my-bridge' } }));
    assert.deepEqual(custom.result.serverInfo, { name: 'my-bridge', version: pkg.version });
});

test('getBanner without color is plain text with the name, version and install command', () => {
    const banner = getBanner({ color: false, width: 80, version: '9.9.9' });
    assert.equal(banner, strip(banner));
    assert.match(banner, /orman-baileys v9\.9\.9/);
    assert.match(banner, /Modded Baileys for Node\.js/);
    assert.match(banner, /npm i orman-baileys/);
});

test('getBanner accepts a version with a leading v', () => {
    assert.match(getBanner({ color: false, version: 'v2.0.0' }), /orman-baileys v2\.0\.0/);
});

test('colored banner draws the logo with true color and fits the width', () => {
    const banner = getBanner({ color: true, width: 80, stream: tty(24) });
    assert.match(banner, /\x1b\[38;2;3;34;50m/); // navy tile
    assert.match(banner, /\x1b\[38;2;46;240;102m/); // green tick
    const rows = banner.split('\n');
    assert.equal(rows.length, 14);
    for (const row of rows)
        assert.ok([...strip(row)].length <= 80, `row too wide: ${JSON.stringify(strip(row))}`);
    // no style leaks past the end of a row: the last color/style code in each row is a reset
    for (const row of rows) {
        const codes = row.match(ANSI) ?? [];
        assert.equal(codes.at(-1), '\x1b[0m');
        assert.doesNotMatch(row, / $/);
    }
});

test('256-color terminals get 256-color codes only', () => {
    const banner = getBanner({ color: true, width: 80, stream: tty(8) });
    assert.match(banner, /\x1b\[38;5;\d+m/);
    assert.doesNotMatch(banner, /\x1b\[[34]8;2;/);
});

test('narrow terminals get a single line', () => {
    assert.equal(getBanner({ color: false, width: 30 }).split('\n').length, 1);
    assert.equal(getBanner({ color: true, width: 50, stream: tty(24) }).split('\n').length, 1);
    assert.equal(getBanner({ color: false, width: 120, compact: true }).split('\n').length, 1);
    assert.ok(getBanner({ color: false, width: 120, compact: false }).split('\n').length > 1);
});

test('auto color follows the terminal, NO_COLOR and FORCE_COLOR', () => {
    const none = { NO_COLOR: undefined, FORCE_COLOR: undefined, TERM: 'xterm-256color', COLORTERM: undefined };
    withEnv(none, () => {
        assert.match(getBanner({ width: 80, stream: tty(24) }), /\x1b\[/); // color terminal
        assert.equal(getBanner({ width: 80, stream: { isTTY: false } }), strip(getBanner({ width: 80, stream: { isTTY: false } })));
        assert.equal(getBanner({ width: 80, stream: tty(4) }), strip(getBanner({ width: 80, stream: tty(4) }))); // 16 colors: too few
    });
    withEnv({ ...none, NO_COLOR: '1' }, () => {
        const banner = getBanner({ width: 80, stream: tty(24) });
        assert.equal(banner, strip(banner));
        assert.match(getBanner({ width: 80, color: true, stream: tty(24) }), /\x1b\[/); // an explicit option wins
    });
    withEnv({ ...none, FORCE_COLOR: '1' }, () => {
        assert.match(getBanner({ width: 80, stream: { isTTY: false } }), /\x1b\[38;5;/);
    });
    withEnv({ ...none, FORCE_COLOR: '0' }, () => {
        const banner = getBanner({ width: 80, stream: tty(24) });
        assert.equal(banner, strip(banner));
    });
    withEnv({ ...none, TERM: 'dumb' }, () => {
        const banner = getBanner({ width: 80, stream: tty(24) });
        assert.equal(banner, strip(banner));
    });
});

test('printBanner writes the banner once, to the given stream, and returns it', () => {
    const chunks = [];
    const stream = { columns: 80, write: (chunk) => chunks.push(chunk) };
    const banner = printBanner({ color: false, stream });
    assert.equal(chunks.length, 1);
    assert.equal(chunks[0], `${banner}\n`);
    assert.match(banner, /orman-baileys/);
});

test('printBanner defaults to stderr so stdout stays clean', () => {
    const script = "import('./engine/config/banner.js').then((m) => m.printBanner({ color: false }))";
    const root = fileURLToPath(new URL('..', import.meta.url));
    const run = spawnSync(process.execPath, ['-e', script], { cwd: root, encoding: 'utf8' });
    assert.equal(run.status, 0);
    assert.equal(run.stdout, '');
    assert.match(run.stderr, /orman-baileys v/);
});

test('importing the identity and banner modules prints nothing', () => {
    const script = "Promise.all([import('./engine/config/identity.js'), import('./engine/config/banner.js')])";
    const root = fileURLToPath(new URL('..', import.meta.url));
    const run = spawnSync(process.execPath, ['-e', script], { cwd: root, encoding: 'utf8' });
    assert.equal(run.status, 0);
    assert.equal(run.stdout, '');
    assert.equal(run.stderr, '');
});
