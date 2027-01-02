import assert from 'node:assert/strict';
import { Then } from '@cucumber/cucumber';

const PROMPT = 'section:has(> h2:text-is("這一團的提示詞")) pre';

Then('提示詞寫著這一團的試算表', async function () {
  const text = await this.app.locator(PROMPT).innerText();
  const { id } = this.services.google.active.find(({ name }) => name === '大阪');
  assert.match(text, /開了「大阪」這一團/);
  assert(text.includes(`/spreadsheets/d/${id}/`), text);
});

Then('說明書沒有寫是哪一份試算表', async function () {
  const text = await this.app.locator('.skill pre').innerText();
  assert.match(text, /^---\nname: /);
  this.services.google.active.forEach(({ id }) => assert(!text.includes(`/d/${id}/`)));
});
