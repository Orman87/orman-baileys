import { proto } from '../../schema/index.js';
import type { WAMessageContent, WAMessageKey } from '../typings/index.js';
import type { BinaryNode } from '../wire/binary/index.js';
export type ReportingField = {
    f: number;
    m?: boolean;
    s?: ReportingField[];
};
export declare const shouldIncludeReportingToken: (message: proto.IMessage) => boolean;
export declare const getMessageReportingToken: (msgProtobuf: Buffer, message: WAMessageContent, key: WAMessageKey) => Promise<BinaryNode | null>;
