import { currentTrip } from '../entities/trip/index.js';

/**
 * 重新整理時回到剛才那一頁，填到一半的內容也還在。關掉再打開的不算，會從頭開始。
 * 離開網頁的那一刻把每一層頁面記在 sessionStorage，關掉就沒有了。
 */
const PLACE = 'split_place';
const PASSING = ['hello', 'loading', 'member', 'storage', 'full', 'notice-welcome']; // 打開時自己會決定要不要出現的頁面，不用記

export function keepPlace(screen) {
  const { stack, current } = screen;
  if (!current || PASSING.includes(current.entry.name)) return;
  Object.assign(current.entry, { scroll: scrollY });
  try {
    sessionStorage.setItem(PLACE, JSON.stringify({ trip: currentTrip.id, stack }));
  } catch {
    /* 記不了就從頭開始 */
  }
}

export function watchPlace(screen) {
  addEventListener('pagehide', () => keepPlace(screen));
  document.addEventListener('visibilitychange', () => document.hidden && keepPlace(screen));
}

/** 重新整理的話，瀏覽器還留著這一頁的紀錄。從通知進來的網址有 #，不算。 */
export const isReload = () => history.state?.depth !== undefined && !location.hash;

/** 剛才那一頁。從別的團的網址進來的就沒有。 */
export function lastPlace(tripInAddress) {
  try {
    const place = JSON.parse(sessionStorage.getItem(PLACE));
    return place?.trip === tripInAddress && Array.isArray(place.stack) ? place : null;
  } catch {
    return null;
  }
}
