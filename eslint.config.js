import js from '@eslint/js';
import globals from 'globals';

const cleanCode = {
  complexity: ['error', 12],
  'max-depth': ['error', 3],
  'max-params': ['error', 4],
  'max-lines': ['error', { max: 320, skipBlankLines: true, skipComments: true }],
  'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
  'no-unused-vars': ['error', { ignoreRestSiblings: true }],
  'no-param-reassign': 'error',
  'no-var': 'error',
  'prefer-const': 'error',
  eqeqeq: 'error',
  'no-restricted-syntax': [
    'error',
    { selector: "BinaryExpression[operator='instanceof']", message: '不要用 instanceof，改看物件自己的欄位。' }
  ]
};

/** 後端只有 repositories 可以碰儲存和網路；規則（domain）不能依賴任何一層。 */
const layer = (files, forbidden, message) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { patterns: [{ group: forbidden, message }] }] }
});

export default [
  {
    ignores: [
      'node_modules',
      'dist',
      'frontend/public',
      'backend/ledger',
      '**/.wrangler',
      'backend/server/src/database/compiled-functions.js'
    ]
  },
  js.configs.recommended,
  { files: ['**/*.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module' }, rules: cleanCode },
  {
    files: ['frontend/**/*.js', 'backend/**/*.js'],
    languageOptions: { globals: { ...globals.browser, __APP_VERSION__: 'readonly' } }
  },
  {
    files: ['frontend/src/app/service-worker.js'],
    languageOptions: { globals: { ...globals.serviceworker, __PRECACHE_FILES__: 'readonly' } }
  },
  {
    files: ['tests/**/*.js', '*.config.js', 'tools/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: { 'max-lines': 'off', 'max-lines-per-function': 'off', 'max-params': 'off' }
  },
  layer(['backend/common/**/*.js'], ['**/personal/**', '**/ledger/**'], 'common 不能依賴其他資料夾'),
  layer(
    ['backend/personal/domain/**/*.js'],
    ['**/repositories/**', '**/services/**', '**/controllers/**'],
    '規則不能依賴儲存或服務'
  ),
  layer(['backend/personal/repositories/**/*.js'], ['**/services/**', '**/controllers/**'], 'repository 不能依賴上層'),
  layer(
    ['backend/personal/services/**/*.js'],
    ['**/controllers/**', '**/repositories/**'],
    'service 要用傳進來的 repository，不能自己 import'
  ),
  layer(['backend/personal/controllers/**/*.js'], ['**/repositories/**'], 'controller 只能透過 service'),
  // 一起的團的後端：controllers → ledger → models，database 是 ORM 的驅動程式，views 負責輸出
  layer(['backend/server/src/models/**/*.js'], ['../**'], 'Model 只描述資料，不能依賴其他資料夾'),
  layer(
    ['backend/server/src/ledger/**/*.js'],
    ['**/database/**', '**/sheets/**', '**/controllers/**', '**/views/**', '**/trips/**'],
    '帳的規則只能用 Model，不能知道資料存在試算表'
  ),
  layer(
    ['backend/server/src/controllers/**/*.js'],
    ['**/database/**', '**/sheets/**', '**/models/**', '**/views/**'],
    'controller 檢查內容之後交給 ledger，不能自己碰資料'
  ),
  layer(
    ['backend/server/src/database/**/*.js'],
    ['**/controllers/**', '**/views/**', '**/trips/**', '**/ledger/**'],
    'ORM 的驅動程式不能依賴帳的規則'
  ),
  layer(
    ['frontend/**/*.js'],
    [
      '**/backend/personal/domain/**',
      '**/backend/personal/repositories/**',
      '**/backend/personal/services/**',
      '**/backend/personal/controllers/**'
    ],
    '前端只能用 shared/api'
  )
];
