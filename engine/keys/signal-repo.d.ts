import type { LIDMapping, SignalAuthState } from '../typings/index.js';
import type { SignalRepositoryWithLIDStore } from '../typings/signal.js';
import type { ILogger } from '../config/logger.js';
export declare function makeLibSignalRepository(auth: SignalAuthState, logger: ILogger, pnToLIDFunc?: (jids: string[]) => Promise<LIDMapping[] | undefined>): SignalRepositoryWithLIDStore;
