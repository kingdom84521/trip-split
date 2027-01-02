/** build 的設定，見 frontend/.env.*。 */
const { VITE_DEVELOPER_BUILD, VITE_ALLOW_COMPUTER, VITE_SERVER_URL, BASE_URL } = import.meta.env;

export const isDeveloperBuild = VITE_DEVELOPER_BUILD === 'true';
export const allowsComputer = VITE_ALLOW_COMPUTER === 'true';
/** 後端在 Cloudflare 的網址，空的就不會連。 */
export const serverUrl = VITE_SERVER_URL;
export const baseUrl = BASE_URL;
export const version = __APP_VERSION__;

export const APP_NAME = '旅遊錢錢助手';
