import type { USyncQueryProtocol } from '../../typings/usync.js';
import { type BinaryNode } from '../../wire/binary/index.js';
import { USyncUser } from '../user.js';
export declare class USyncUsernameProtocol implements USyncQueryProtocol {
    name: string;
    getQueryElement(): BinaryNode;
    getUserElement(user: USyncUser): BinaryNode | null;
    parser(node: BinaryNode): string | null;
}
