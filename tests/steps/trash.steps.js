import { Given, When } from '@cucumber/cucumber';

/** 大家共用的那一份，丟掉或還原。後端馬上重新讀，不用真的等一分鐘。 */
function setTrashed(world, trashed) {
  const file = [...world.services.google.files.values()].find(({ isOthers }) => isOthers);
  Object.assign(file, { trashed });
  world.services.worker.groups.restart(world.group.id);
}

Given('大家共用的試算表被丟到垃圾桶', function () {
  setTrashed(this, true);
});

When('大家共用的試算表還原了', function () {
  setTrashed(this, false);
});
