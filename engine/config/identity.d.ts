/** Version of the installed orman-baileys package. */
export declare const ORMAN_VERSION: string;
export interface OrmanIdentity {
    readonly name: 'orman-baileys';
    readonly version: string;
    readonly tagline: string;
    readonly license: 'MIT';
    readonly author: string;
    /** The install command shown in the terminal banner. */
    readonly install: string;
}
/** Name and version of this build. Frozen; safe to log or show in a UI. */
export declare const ORMAN: Readonly<OrmanIdentity>;
