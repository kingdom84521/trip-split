import { checkNotice, NoticeState, turnOffNotice } from '../../../../entities/notice/index.js';
import { currentTrip } from '../../../../entities/trip/index.js';
import { api } from '../../../../shared/api/index.js';
import { dataChanged, h, waitAtMost } from '../../../../shared/lib/index.js';
import { box, button, confirmButton, heading, note, pageHeader } from '../../../../shared/ui/index.js';

const NOTICE_WAIT_MS = 5000;

/** 先把還沒存的存到自己的試算表，丟到垃圾桶之後才救得回來。 */
async function saveFirst(page) {
  if (!api.account.isConnected) return;
  await page.run(async () => {
    await api.sync.waitUntilIdle();
    page.state.isUnsaved = !(await api.sync.sync(currentTrip.info));
  });
}

/** 拿掉之後就不用再收到這一團的通知。關不掉也沒關係。 */
async function stopNotice(id) {
  if ((await checkNotice(id)) === NoticeState.ON) await turnOffNotice(id);
}

async function remove(page) {
  const { id } = currentTrip;
  const isDone = await page.run(async () => {
    await waitAtMost(NOTICE_WAIT_MS, stopNotice(id)).catch(() => {});
    await api.sync.waitUntilIdle();
  });
  if (!isDone) return;
  api.trips.remove(id);
  currentTrip.select('');
  history.replaceState(history.state, '', currentTrip.address);
  page.reset('trips');
  api.sync.sync(null); // 在背後把自己的試算表丟到垃圾桶
}

const checkAgain = page =>
  page.run(async () => {
    await api.trips.refresh(currentTrip.id);
    dataChanged.send();
  });

const lostBox = page =>
  box(
    heading('試算表被刪掉了'),
    h('p', {}, '開團的人到 Google 雲端硬碟的垃圾桶還原，大家就能繼續用。超過 30 天就救不回來了。'),
    button(page.isBusy ? '處理中' : '還原好了，再看一次', () => checkAgain(page), { kind: 'go', disabled: page.isBusy })
  );

function consequence({ solo }) {
  const mine = solo ? '這一團的紀錄' : '你的花費和代購';
  const others = solo ? '' : '大家的帳不會動。';
  if (!api.account.isConnected) return `${mine}只存在這支手機，拿掉就救不回來了。${others}`;
  return `${mine}會丟到 Google 雲端硬碟的垃圾桶，30 天內還救得回來。${others}`;
}

/** 從我的團拿掉這一團。大家共用的試算表被刪掉的時候，也在這裡說明怎麼辦。 */
export const removeTripPage = {
  name: 'remove-trip',
  isLive: true,
  onShow: saveFirst,
  render: page => {
    const { info } = currentTrip;
    return {
      header: pageHeader(page, '把這團拿掉'),
      main: [
        info.isLost && lostBox(page),
        h('p', {}, consequence(info)),
        page.state.isUnsaved && note('有紀錄還沒存到試算表，拿掉就救不回來了。'),
        confirmButton(page, { text: '把這團拿掉', confirm: '確定拿掉', onConfirm: () => remove(page) })
      ]
    };
  }
};
