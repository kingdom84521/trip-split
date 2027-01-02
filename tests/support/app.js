import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium, webkit } from 'playwright';

/** 真的瀏覽器跑 build 好的 app，外部的服務都換成假的。 */
const DIST = new URL('../../dist', import.meta.url).pathname;
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.md': 'text/plain',
  '.gs': 'text/plain'
};
const SCREEN = { width: 390, height: 844 };
/** 假的 Google 登入程式。每問一次就通知測試一次。 */
const signIn = isBlocked => `
  window.google = { accounts: { oauth2: { initCodeClient: options => ({ requestCode() {
    if (${isBlocked}) return setTimeout(() => options.error_callback({ type: 'popup_failed_to_open' }), 10);
    fetch('https://accounts.google.com/asked', { mode: 'no-cors' });
    setTimeout(() => options.callback({ code: 'code' }), 10);
  } }) } } };`;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
/** 沒有換成假的就連不出去，測試不會碰到真的服務。 */
const OFFLINE = ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'];
const IS_WEBKIT = process.env.BROWSER === 'webkit';

let browser = null;
let server = null;

/** publish 是把網站換成現在的版本。 */
export async function startServer(root = DIST) {
  let folder = root;
  const http = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const name = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
    try {
      const content = await readFile(folder + decodeURIComponent(name)); // 先讀到，才知道要不要回 404
      response.writeHead(200, { 'Content-Type': TYPES[extname(name)] || 'application/octet-stream' }).end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(resolve => http.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${http.address().port}/`,
    close: () => http.close(),
    publish: () => {
      folder = DIST;
    }
  };
}

export async function launch() {
  server = await startServer();
  const { CHROME_PATH } = process.env;
  browser = IS_WEBKIT
    ? await webkit.launch()
    : await chromium.launch({ args: OFFLINE, ...(CHROME_PATH && { executablePath: CHROME_PATH }) });
}

export async function shutDown() {
  await browser?.close();
  server?.close();
}

export const getBrowser = () => browser;

/** 登入的程式、有沒有問過、整頁過去再回來。 */
function answerSignIn(route, services) {
  const { pathname, searchParams } = new URL(route.request().url());
  if (pathname === '/gsi/client') return route.fulfill({ contentType: 'text/javascript', body: signIn(services.isPopupBlocked) });
  Object.assign(services, { asked: services.asked + 1 });
  if (pathname === '/asked') return route.fulfill({ body: '' });
  const answer = new URLSearchParams({
    state: searchParams.get('state'),
    ...(services.isDenied ? { error: 'access_denied' } : { code: 'code' })
  });
  const back = `${searchParams.get('redirect_uri')}?${answer}`;
  return route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(back)})</script>` });
}

async function connectFakes(context, services) {
  await context.route('https://accounts.google.com/**', route => answerSignIn(route, services));
  await context.route(
    url => services.handles(url.href),
    async route => {
      const request = route.request();
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      try {
        const { status, json } = await services.handle(request.url(), request.method(), request.postData());
        return await route.fulfill({ status, headers: CORS, json });
      } catch (error) {
        if (error.message !== 'Failed to fetch') services.unknown.push(error.message);
        return route.abort();
      }
    }
  );
}

const PHONE = { seed: {}, platform: IS_WEBKIT ? 'iPhone' : 'Linux armv81', serviceWorkers: 'block' };

function contextOptions({ seed, position, userAgent, serviceWorkers, url }) {
  const localStorage = Object.entries(seed).map(([name, value]) => ({ name, value }));
  return {
    viewport: SCREEN,
    hasTouch: true,
    isMobile: true,
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    storageState: { cookies: [], origins: [{ origin: new URL(url).origin, localStorage }] },
    serviceWorkers,
    ...(userAgent && { userAgent }),
    ...(position && { geolocation: position, permissions: ['geolocation'] })
  };
}

/** 一支手機。seed 是一開始 localStorage 裡的東西；platform 是電腦的話就會被擋下來；prepare 可以把手機的功能換成假的。 */
export async function openPhone(services, options = {}) {
  const { time, prepare, platform, url, ...phone } = { ...PHONE, url: server.url, ...options };
  const context = await browser.newContext(contextOptions({ ...phone, url }));
  await context.addInitScript(name => {
    Object.defineProperty(navigator, 'platform', { get: () => name });
    navigator.share = async ({ text }) => {
      window.sharedText = text;
    };
  }, platform);
  await prepare?.(context);
  await connectFakes(context, services);
  const page = await context.newPage();
  if (time) await page.clock.setFixedTime(new Date(time));
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.stack));
  page.on(
    'console',
    message =>
      message.type() === 'error' && !/Failed to load resource|net::ERR/.test(message.text()) && errors.push(message.text())
  );
  return { context, page, errors, url };
}
