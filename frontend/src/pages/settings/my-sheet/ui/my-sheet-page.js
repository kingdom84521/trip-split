import { currentTrip } from '../../../../entities/trip/index.js';
import { connect, connectBox, syncText } from '../../../../features/connect-google/index.js';
import { api, SyncState } from '../../../../shared/api/index.js';
import { h } from '../../../../shared/lib/index.js';
import { box, button, line, linkButton, muted, pageHeader } from '../../../../shared/ui/index.js';

const phoneOnlyView = page =>
  connectBox(page, { title: '存在我的 Google', text: '換手機也不會不見，還有總覽。只會碰這個 app 建立的檔案。' });

function syncedView(page) {
  const { state, error } = api.sync.status;
  const url = api.sheetLinks.expenses(currentTrip.info);
  const text = state === SyncState.RECONNECT ? '重新連接' : '現在同步';
  return [
    box(line(syncText(), { sub: api.account.email })),
    error && h('p', { class: 'muted copyable' }, error),
    url && linkButton('打開我的試算表', url),
    button(page.isBusy ? '同步中' : text, () => connect(page), { disabled: page.isBusy }),
    muted('我的花費和代購只有你看得到。')
  ];
}

export const mySheetPage = {
  name: 'my-sheet',
  isLive: true,
  onShow: () => api.account.prepare(),
  render: page => ({
    header: pageHeader(page, '我的試算表'),
    main: api.sync.status.state === SyncState.PHONE_ONLY ? phoneOnlyView(page) : syncedView(page)
  })
};
