// orman-baileys · config/banner
// Terminal banner. Opt-in: importing this file prints nothing and touches no global state.
// The logo is drawn at runtime from geometry (no image data) with half-block characters.
import { ORMAN, ORMAN_VERSION } from './identity.js';

const CSI = '\x1b[';
const RESET = `${CSI}0m`;

const PALETTE = {
    navy: [3, 34, 50],
    teal: [1, 178, 185],
    aqua: [1, 215, 181],
    green: [46, 240, 102],
    paper: [255, 255, 255]
};

// Layout. The tile is TILE_COLS x TILE_ROWS cells; every cell holds two stacked pixels.
const TILE_COLS = 28;
const TILE_ROWS = 14;
const TILE_RADIUS = 5; // corner radius in pixels
const FULL_MIN_WIDTH = 60; // tile + text with color
const PLAIN_MIN_WIDTH = 40; // text only

// ── logo geometry ───────────────────────────────────────────────────────────
// Three overlapping read-receipt ticks that get brighter left to right.
// Unit space, y grows downwards; each tick is: short arm down, long arm up.
// The mark is sampled once per pixel (no anti-aliasing): blended edge pixels turn
// muddy at this size, and crisp pixels read better.
const TICK = { short: [0, 0.55], mid: [0.26, 0.82], long: [0.96, 0.12], step: 0.44 };
const GLYPH_SIZE = 11.4; // size of one tick, in pixels
const STROKE = 0.22; // stroke width relative to the tick size
const GAP = 0.6; // cut-out around a tick where it crosses the previous one, in pixels
const TICK_COLORS = [PALETTE.teal, PALETTE.aqua, PALETTE.green];
// Centre of the glyph in unit space, used to centre it in the tile.
const INK = { cx: (TICK.long[0] + 2 * TICK.step) / 2, cy: (TICK.long[1] + TICK.mid[1]) / 2 };

const distanceToSegment = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

const insideRoundedRect = (px, py, w, h, r) => {
    const qx = Math.abs(px - w / 2) - (w / 2 - r);
    const qy = Math.abs(py - h / 2) - (h / 2 - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) <= r;
};

/** Rasterise the logo tile into a grid of [r, g, b] pixels (null = outside the tile). */
const rasteriseLogo = (cols, rows) => {
    const w = cols;
    const h = rows * 2;
    const s = GLYPH_SIZE;
    const half = (STROKE * s) / 2;
    const originX = w / 2 - INK.cx * s;
    const originY = h / 2 - INK.cy * s;
    const distanceToTick = (px, py, i) => {
        const ox = originX + i * TICK.step * s;
        const a = [ox + TICK.short[0] * s, originY + TICK.short[1] * s];
        const b = [ox + TICK.mid[0] * s, originY + TICK.mid[1] * s];
        const c = [ox + TICK.long[0] * s, originY + TICK.long[1] * s];
        return Math.min(distanceToSegment(px, py, a[0], a[1], b[0], b[1]), distanceToSegment(px, py, b[0], b[1], c[0], c[1]));
    };
    const pixels = [];
    for (let y = 0; y < h; y++) {
        const row = [];
        for (let x = 0; x < w; x++) {
            const px = x + 0.5;
            const py = y + 0.5;
            if (!insideRoundedRect(px, py, w, h, TILE_RADIUS)) {
                row.push(null);
                continue;
            }
            let color = PALETTE.navy;
            for (let i = 0; i < TICK_COLORS.length; i++) {
                const d = distanceToTick(px, py, i);
                if (i > 0 && d <= half + GAP)
                    color = PALETTE.navy;
                if (d <= half)
                    color = TICK_COLORS[i];
            }
            row.push(color);
        }
        pixels.push(row);
    }
    return pixels;
};

// ── color output ───────────────────────────────────────────────────────────
const to256 = ([r, g, b]) => {
    if (Math.abs(r - g) < 8 && Math.abs(g - b) < 8) {
        if (r < 8)
            return 16;
        if (r > 248)
            return 231;
        return Math.round(((r - 8) / 247) * 24) + 232;
    }
    const level = (v) => Math.round((v / 255) * 5);
    return 16 + 36 * level(r) + 6 * level(g) + level(b);
};
const fgCode = (c, depth) => (depth >= 24 ? `${CSI}38;2;${c[0]};${c[1]};${c[2]}m` : `${CSI}38;5;${to256(c)}m`);
const bgCode = (c, depth) => (depth >= 24 ? `${CSI}48;2;${c[0]};${c[1]};${c[2]}m` : `${CSI}48;5;${to256(c)}m`);

/** Color depth to use: 0 = plain text, 8 = 256 colors, 24 = true color. */
const resolveColorDepth = (color, stream, env) => {
    if (color === false)
        return 0;
    const truecolor = /^(truecolor|24bit)$/i.test(env.COLORTERM || '');
    if (color === true)
        return truecolor || (typeof stream?.getColorDepth === 'function' && safeDepth(stream, env) >= 24) ? 24 : 8;
    // 'auto': https://no-color.org and FORCE_COLOR first, then what the terminal reports
    if (env.NO_COLOR !== undefined && env.NO_COLOR !== '')
        return 0;
    const force = env.FORCE_COLOR;
    if (force !== undefined) {
        if (force === '0' || force === 'false')
            return 0;
        return force === '3' || truecolor ? 24 : 8;
    }
    if (!stream?.isTTY || env.TERM === 'dumb')
        return 0;
    const depth = typeof stream.getColorDepth === 'function' ? safeDepth(stream, env) : truecolor ? 24 : 8;
    return depth >= 24 ? 24 : depth >= 8 ? 8 : 0;
};
const safeDepth = (stream, env) => {
    try {
        return stream.getColorDepth(env);
    }
    catch {
        return 0;
    }
};

/** Half-block rendering: one text row = two pixel rows (upper half block, foreground over background). */
const renderTile = (pixels, depth) => {
    const rows = [];
    for (let y = 0; y < pixels.length; y += 2) {
        let line = '';
        let fg = '';
        let bg = '';
        // only emit a color code when the color actually changes along the row
        const setFg = (c) => {
            const key = c.join();
            if (key !== fg) {
                line += fgCode(c, depth);
                fg = key;
            }
        };
        const setBg = (c) => {
            const key = c.join();
            if (key !== bg) {
                line += bgCode(c, depth);
                bg = key;
            }
        };
        const clearBg = () => {
            if (bg) {
                line += `${CSI}49m`;
                bg = '';
            }
        };
        for (let x = 0; x < pixels[y].length; x++) {
            const top = pixels[y][x];
            const bottom = pixels[y + 1][x];
            if (!top && !bottom) {
                clearBg();
                line += ' ';
            }
            else if (top && !bottom) {
                clearBg();
                setFg(top);
                line += '▀';
            }
            else if (!top && bottom) {
                clearBg();
                setFg(bottom);
                line += '▄';
            }
            else {
                setFg(top);
                setBg(bottom);
                line += '▀';
            }
        }
        rows.push(`${line.replace(/ +$/, '')}${RESET}`);
    }
    return rows;
};

const makeStyle = (depth) => {
    if (!depth)
        return { name: (s) => s, tagline: (s) => s, dim: (s) => s, prompt: (s) => s, ticks: () => '✓✓✓' };
    const wrap = (open, s) => `${open}${s}${RESET}`;
    return {
        name: (s) => wrap(`${CSI}1m${fgCode(PALETTE.paper, depth)}`, s),
        tagline: (s) => wrap(fgCode(PALETTE.aqua, depth), s),
        dim: (s) => wrap(fgCode(PALETTE.teal, depth), s),
        prompt: (s) => wrap(fgCode(PALETTE.green, depth), s),
        ticks: () => TICK_COLORS.map((c) => `${fgCode(c, depth)}✓`).join('') + RESET
    };
};

/**
 * Build the banner text.
 * Color is used only on a color-capable terminal (NO_COLOR and FORCE_COLOR are honored),
 * and the layout falls back to a few plain lines, or a single line, on narrow terminals.
 */
export const getBanner = (options = {}) => {
    const stream = options.stream ?? process.stderr;
    const depth = resolveColorDepth(options.color ?? 'auto', stream, process.env);
    const columns = Number.isFinite(options.width) ? options.width : Number.isFinite(stream?.columns) ? stream.columns : 80;
    const version = String(options.version ?? ORMAN_VERSION).replace(/^v/i, '');
    const style = makeStyle(depth);
    const minWidth = depth ? FULL_MIN_WIDTH : PLAIN_MIN_WIDTH;
    const compact = options.compact === true || (options.compact !== false && columns < minWidth);
    if (compact) {
        const head = `${style.ticks()} ${style.name(ORMAN.name)} ${style.dim(`v${version}`)}`;
        // tagline only when it fits: "✓✓✓ orman-baileys v1.1.18 · Modded Baileys for Node.js"
        const full = `${head} ${style.dim('·')} ${style.tagline(ORMAN.tagline)}`;
        const visible = `✓✓✓ ${ORMAN.name} v${version} · ${ORMAN.tagline}`.length;
        return visible <= columns ? full : head;
    }
    const text = [
        `${style.name(ORMAN.name)} ${style.dim(`v${version}`)}`,
        style.tagline(ORMAN.tagline),
        '',
        `${style.prompt('$')} ${ORMAN.install}`
    ];
    if (!depth)
        return [`${style.ticks()} ${text[0]}`, ...text.slice(1).map((l) => (l ? `    ${l}` : l))].filter((l) => l !== '').join('\n');
    const tile = renderTile(rasteriseLogo(TILE_COLS, TILE_ROWS), depth);
    const first = Math.floor((tile.length - text.length) / 2);
    return tile
        .map((row, i) => {
        const line = text[i - first];
        return line ? `${row}   ${line}` : row;
    })
        .join('\n');
};

/**
 * Print the banner (to stderr by default, so it never mixes into piped output or an MCP stdio stream).
 * Returns the text that was written, without the final newline.
 */
export const printBanner = (options = {}) => {
    const stream = options.stream ?? process.stderr;
    const banner = getBanner({ ...options, stream });
    stream.write(`${banner}\n`);
    return banner;
};
