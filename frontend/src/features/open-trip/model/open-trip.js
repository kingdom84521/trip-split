import { currentTrip } from '../../../entities/trip/index.js';
import { api } from '../../../shared/api/index.js';
import { dataChanged } from '../../../shared/lib/index.js';
import { checkNotice, keepRegistered, NoticeState, rememberTripUrl, turnOnNotice } from '../../../entities/notice/index.js';

const HOME = 'itinerary';
const NOTICE_WAIT_MS = 3000;

const updateAddress = () => history.replaceState(history.state, '', currentTrip.address);

function selectTrip(id) {
  currentTrip.select(id);
  api.trips.touch(id);
  document.title = currentTrip.info.title;
  updateAddress();
}

/** 在背後換成最新的資料。連不上就先看上次的。 */
async function refreshInBackground(id) {
  try {
    await api.trips.refresh(id);
    if (currentTrip.id === id) keepAddress(); // 剛剛才認領到自己的名字的話，網址會變
  } catch {
    /* 畫面上面會寫沒有網路，或是試算表被刪掉了 */
  }
  dataChanged.send();
  if (currentTrip.id !== id) return;
  await checkNotice(id);
  keepRegistered(id).catch(() => {}); // 下次打開再試
}

/** 網址跟著我是誰變，主畫面的圖示和通知會用到。 */
export function keepAddress() {
  updateAddress();
  if (currentTrip.info.me) rememberTripUrl(currentTrip.id);
}

/** 第一次進這一團：允許過通知就直接登記，iPhone 要先安裝的話回傳 true，要說明一次。 */
async function mustInstallForNotice({ id, first }) {
  if (!first) return false;
  api.trips.finishWelcome(id);
  const state = await Promise.race([checkNotice(id), new Promise(resolve => setTimeout(resolve, NOTICE_WAIT_MS))]);
  if (state === NoticeState.READY) turnOnNotice(id).catch(() => {}); // 沒有登記到，設定裡還可以打開
  return state === NoticeState.INSTALL;
}

/**
 * 進到一起的團之前先問我是誰，再看行程。
 * navigation 是可以 reset 的東西（這一頁或整個畫面），landing 是最後要到哪一頁，candidate 是網址說我可能是誰。
 */
export async function continueOpening(navigation, { landing = HOME, candidate = null } = {}) {
  const { id, info, context } = currentTrip;
  if (!info.solo) {
    if (!context.members.includes(info.me)) return navigation.reset('member', { candidate });
    if ((await mustInstallForNotice(info)) && currentTrip.id === id) return navigation.reset('notice-welcome');
  }
  return currentTrip.id === id && navigation.reset(landing);
}

/** 還沒決定我是誰的時候，看網址知不知道。以前的網址寫的是第幾個人，只有舊的程式還看得懂。 */
async function findCandidate(link) {
  const { id, info, context } = currentTrip;
  const who = api.trips.parseLink(link);
  if (info.solo || !who) return null;
  if (info.tag && who.member === info.member) return null; // 就是這支手機自己的網址
  const isDecided = context.members.includes(info.me);
  if (api.members.canJoinByName(id)) {
    const person = await api.members.identify(id, who.member).catch(() => null);
    if (!isDecided) return person;
    if (person?.tag === info.tag) api.members.adopt(id, person); // 同一個人的另一支手機，掃過就都能改名字
    return null;
  }
  if (isDecided) return null;
  if (context.members[who.slot]) api.members.choose(id, context.members[who.slot]);
  return null;
}

/** 打開一團。先用上次的資料打開畫面，再在背後換成最新的；第一次打開要等讀到資料。link 是打開的網址。 */
export async function openTrip(navigation, id, { landing, link = '' } = {}) {
  selectTrip(id);
  if (!api.seats.isHeldFor(currentTrip.info) && !(await api.seats.take(currentTrip.info)))
    return navigation.reset('full', { id, landing, link });
  if (currentTrip.id !== id) return undefined;
  if (!currentTrip.context.isLoaded) return navigation.reset('loading', { id, landing, link });
  const candidate = await findCandidate(link);
  if (currentTrip.id !== id) return undefined;
  keepAddress();
  refreshInBackground(id);
  return continueOpening(navigation, { landing, candidate });
}
