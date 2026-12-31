import type { USyncQueryProtocol } from '../../typings/usync.js';
import type { BinaryNode } from '../../wire/binary/index.js';
import type { USyncUser } from '../user.js';
export declare class USyncLIDProtocol implements USyncQueryProtocol {
    name: string;
    getQueryElement(): BinaryNode;
    getUserElement(user: USyncUser): BinaryNode | null;
    parser(node: BinaryNode): string | null;
}
