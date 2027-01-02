import { createBackend } from '../../../../backend/personal/index.js';
import { isDeveloperBuild, serverUrl } from '../config/index.js';

/** 前端跟資料之間唯一的通道。資料存在手機還是試算表，前端都不用知道。 */
export const api = createBackend({ window, serverUrl, isDeveloperBuild });

export * from '../../../../backend/personal/index.js';
