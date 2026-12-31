/** The parts of a Node stream the banner looks at (a `process.stderr` or `tty.WriteStream` fits). */
export interface BannerStream {
    isTTY?: boolean;
    columns?: number;
    getColorDepth?: (env?: Record<string, string | undefined>) => number;
    write: (chunk: string) => unknown;
}
export interface BannerOptions {
    /** Version shown after the name. Defaults to the installed package version. */
    version?: string;
    /**
     * `true` forces color, `false` forces plain text.
     * `'auto'` (default) uses color only on a color-capable terminal and honors NO_COLOR and FORCE_COLOR.
     */
    color?: boolean | 'auto';
    /** `true` prints one line. `'auto'` (default) switches to one line when the terminal is narrow. */
    compact?: boolean | 'auto';
    /** Columns available. Defaults to the stream's width, then 80. */
    width?: number;
    /** Stream used to detect color support and width, and to print to. Defaults to `process.stderr`. */
    stream?: BannerStream;
}
/** Build the banner text without printing it. */
export declare const getBanner: (options?: BannerOptions) => string;
/**
 * Print the banner (to stderr by default, so it never mixes into piped output or an MCP stdio stream).
 * Returns the text that was written, without the final newline.
 */
export declare const printBanner: (options?: BannerOptions) => string;
