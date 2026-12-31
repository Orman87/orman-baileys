import type { USyncQueryProtocol } from '../../typings/usync.js';
import { type BinaryNode } from '../../wire/binary/index.js';
import { USyncUser } from '../user.js';
export declare class USyncContactProtocol implements USyncQueryProtocol {
    name: string;
    getQueryElement(): BinaryNode;
    getUserElement(user: USyncUser): BinaryNode;
    parser(node: BinaryNode): boolean;
}
