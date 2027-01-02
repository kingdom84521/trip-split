import { currentTrip } from '../entities/trip/index.js';
import { firstSteps } from '../features/first-steps/index.js';
import { openTrip } from '../features/open-trip/index.js';
import { api } from '../shared/api/index.js';
import { allowsComputer, isDeveloperBuild } from '../shared/config/index.js';
import { isComputer, isInstalled, isIPhone, Screen } from '../shared/lib/index.js';
import { hideToast } from '../shared/ui/index.js';
import { catchUp, freshen, startBackground } from './background.js';
import { createBanner } from './banner.js';
import { computerNotice } from './computer-notice.js';
import { pages } from './pages.js';
import { keepSeat } from './seats.js';
import { isReload, lastPlace, watchPlace } from './resume.js';
import './styles/index.css';

/** 長按圖示的捷徑，網址是 ?go=…。以前的圖示用舊的名字，也要能用。 */
const SHORTCUTS = { quick: 'record', day: 'itinerary', buy: 'purchases' };
const DEBTS_HASH = '#debts'; // 按下通知時的網址

function createScreen(root) {
  const banner = createBanner(
    () => screen.draw({ keepScroll: true }),
    () => screen.current.entry.name !== 'remove-trip' && screen.open('remove-trip')
  );
  const screen = new Screen({ pages, root, banner, address: () => currentTrip.address, onChangePage: hideToast });
  return screen;
}

/** iPhone 主畫面上的網站跟 Safari 不共用資料，要用現在的網址打開才知道是哪一團，所以用沒有寫 start_url 的那一份。 */
function chooseManifest() {
  if (!isIPhone) document.querySelector('link[rel=manifest]').href = 'manifest.webmanifest';
}

/** 一打開就要到哪一團。沒有的話就看「我的團」。 */
function findTripToOpen(query) {
  const { trips } = api;
  const id = query.get('s') || '';
  const isKnown = trips.has(id);
  const isFromIPhoneIcon = isIPhone && isInstalled && !location.hash && isKnown && (trips.find(id).solo || trips.find(id).me);
  if (isFromIPhoneIcon) return null; // iPhone 的圖示帶著那一團的網址，加入過了就先選團
  return isKnown || trips.parseLink(location.search) ? { id, isKnown } : null;
}

async function openShortcut(screen, name) {
  const last = api.trips.list().find(trip => trip.solo || trip.me); // 用上次的那一團
  if (!last) return false;
  await openTrip(screen, last.id);
  if (name === 'record' && screen.current.entry.name === 'itinerary') screen.open(name);
  else if (screen.current.entry.name === 'itinerary') screen.reset(name);
  return true;
}

/** 重新整理的話，回到剛才那一頁。 */
function resume(screen, query) {
  const place = lastPlace(query.get('s') || '');
  if (!place || (place.trip && !api.trips.has(place.trip))) return false;
  if (place.trip) currentTrip.select(place.trip);
  if (!screen.resume(place.stack)) return false;
  if (currentTrip.isOpen) document.title = currentTrip.info.title;
  freshen();
  return true;
}

async function openByAddress(screen, query) {
  history.replaceState({ depth: 0 }, '', location.href);
  const shortcut = SHORTCUTS[query.get('go')];
  if (shortcut && (await openShortcut(screen, shortcut))) return;
  const target = findTripToOpen(query);
  if (!target) {
    history.replaceState({ depth: 0 }, '', location.pathname);
    screen.reset('trips');
  } else if (!target.isKnown) screen.reset('loading', { link: location.search });
  else await openTrip(screen, target.id, { link: location.search, landing: location.hash === DEBTS_HASH ? 'split' : undefined });
}

/** 整頁去 Google 允許之後回來的：先把離開之前的網址放回去，再把授權收下來。 */
function takeReturn() {
  const answer = api.account.readReturn();
  if (answer) history.replaceState({ depth: 0 }, '', location.pathname + answer.address);
  return answer;
}

async function finishConnect(screen, answer, goOn) {
  screen.reset('storage');
  if (answer.problem) return screen.current.fail(answer.problem);
  return (await screen.current.run(() => api.connection.finish(answer))) && firstSteps(screen, goOn);
}

async function start() {
  const root = document.getElementById('app');
  chooseManifest();
  if (isComputer && !allowsComputer) return root.replaceChildren(computerNotice());
  if ('serviceWorker' in navigator && !isDeveloperBuild) navigator.serviceWorker.register('sw.js').catch(() => {}); // 網路不好時也打得開
  api.adoptOldRecords();
  const screen = createScreen(root);
  const answer = takeReturn();
  const query = new URLSearchParams(location.search);
  const canResume = !answer && isReload();
  if (!canResume) api.developer.hideIfOff(); // 關掉再打開的，開發人員選項要重新點
  const goOn = async () => (canResume && resume(screen, query)) || openByAddress(screen, query);
  await (answer ? finishConnect(screen, answer, goOn) : firstSteps(screen, goOn));
  watchPlace(screen);
  keepSeat(screen);
  startBackground(screen, { replaceBanner: () => screen.drawBanner() });
  return catchUp(screen);
}

start();
