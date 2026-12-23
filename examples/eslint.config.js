const js = require('@eslint/js');
const globals = require('globals');

// esquery regex literals can't contain a slash and drop backslashes, hence the [char] classes.
const SQLITE_ONLY_SQL = "/strftime[(]|datetime[(] *'now'|GROUP_CONCAT|INSERT OR IGNORE|AUTOINCREMENT/i";
const dialectMessage = 'SQL for one database only. Use the helpers in src/db/dialect.js.';
const portableSql = [
  { selector: `Literal[value=${SQLITE_ONLY_SQL}]`, message: dialectMessage },
  { selector: `TemplateElement[value.raw=${SQLITE_ONLY_SQL}]`, message: dialectMessage },
];
const noDatabaseInRoutes = {
  selector: "CallExpression[callee.name='require'][arguments.0.value=/^[.][.].db([^a-zA-Z0-9_]|$)/]",
  message: 'Routes and controllers never touch the database. Move the query into src/services/.',
};

module.exports = [
  { ignores: ['node_modules/', 'coverage/', 'eslint.config.js'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: { 'no-unused-vars': 'warn', 'no-restricted-syntax': ['error', ...portableSql] },
  },
  {
    files: ['src/**/*.js'],
    rules: { 'max-lines': ['warn', { max: 500, skipBlankLines: true, skipComments: true }] },
  },
  {
    files: ['src/controllers/**/*.js', 'src/routes/**/*.js'],
    rules: { 'no-restricted-syntax': ['error', ...portableSql, noDatabaseInRoutes] },
  },
  { files: ['src/db/dialect.js'], rules: { 'no-restricted-syntax': 'off' } },
];
