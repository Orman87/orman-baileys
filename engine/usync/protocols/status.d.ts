import type { USyncQueryProtocol } from '../../typings/usync.js';
import { type BinaryNode } from '../../wire/binary/index.js';
export type StatusData = {
    status?: string | null;
    setAt?: Date;
};
export declare class USyncStatusProtocol implements USyncQueryProtocol {
    name: string;
    getQueryElement(): BinaryNode;
    getUserElement(): null;
    parser(node: BinaryNode): StatusData | undefined;
}
