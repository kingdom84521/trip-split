import { expensesPage } from '../pages/expenses/expenses/index.js';
import { placePage } from '../pages/expenses/place/index.js';
import { recordPage } from '../pages/expenses/record/index.js';
import { refundPage } from '../pages/expenses/refund/index.js';
import { itineraryPage } from '../pages/itinerary/itinerary/index.js';
import { planCheckPage } from '../pages/itinerary/plan-check/index.js';
import { stopPage } from '../pages/itinerary/stop/index.js';
import { boughtPage } from '../pages/purchases/bought/index.js';
import { buyerPage } from '../pages/purchases/buyer/index.js';
import { feeRulePage } from '../pages/purchases/fee-rule/index.js';
import { photoPage } from '../pages/purchases/photo/index.js';
import { purchaseEditPage } from '../pages/purchases/purchase-edit/index.js';
import { purchasePage } from '../pages/purchases/purchase/index.js';
import { purchasesPage } from '../pages/purchases/purchases/index.js';
import { shippingEditPage } from '../pages/purchases/shipping-edit/index.js';
import { shippingPage } from '../pages/purchases/shipping/index.js';
import { installPage } from '../pages/settings/install/index.js';
import { movePhonePage } from '../pages/settings/move-phone/index.js';
import { myNamePage } from '../pages/settings/my-name/index.js';
import { mySheetPage } from '../pages/settings/my-sheet/index.js';
import { noticePage } from '../pages/settings/notice/index.js';
import { removeTripPage } from '../pages/settings/remove-trip/index.js';
import { settingsPage } from '../pages/settings/settings/index.js';
import { shareTripPage } from '../pages/settings/share-trip/index.js';
import { skillsPage } from '../pages/settings/skills/index.js';
import { orderPage } from '../pages/split/order/index.js';
import { repaymentPage } from '../pages/split/repayment/index.js';
import { splitPage } from '../pages/split/split/index.js';
import { joinTripPage } from '../pages/trips/join-trip/index.js';
import { newTripPage } from '../pages/trips/new-trip/index.js';
import { tripsPage } from '../pages/trips/trips/index.js';
import { fullPage } from '../pages/welcome/full/index.js';
import { helloPage } from '../pages/welcome/hello/index.js';
import { loadingPage } from '../pages/welcome/loading/index.js';
import { memberPage } from '../pages/welcome/member/index.js';
import { noticeWelcomePage } from '../pages/welcome/notice-welcome/index.js';
import { storagePage } from '../pages/welcome/storage/index.js';

/** 每一頁。頁面之間用名字互相打開，所以不用互相 import。 */
export const pages = [
  helloPage,
  loadingPage,
  memberPage,
  storagePage,
  fullPage,
  noticeWelcomePage,
  tripsPage,
  newTripPage,
  joinTripPage,
  itineraryPage,
  planCheckPage,
  stopPage,
  expensesPage,
  recordPage,
  placePage,
  refundPage,
  splitPage,
  orderPage,
  repaymentPage,
  purchasesPage,
  boughtPage,
  purchasePage,
  purchaseEditPage,
  photoPage,
  buyerPage,
  feeRulePage,
  shippingPage,
  shippingEditPage,
  settingsPage,
  shareTripPage,
  noticePage,
  myNamePage,
  movePhonePage,
  mySheetPage,
  installPage,
  skillsPage,
  removeTripPage
];
