// The server and the browser tests; the client has its own in client/.
const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  {
    ignores: ["client/**", "server/public/**", "e2e/dist/**", "e2e/results/**"],
  },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: globals.node,
    },
    rules: {
      // allow `const { dropped, ...rest } = obj` to omit keys
      "no-unused-vars": ["error", { ignoreRestSiblings: true }],
    },
  },
  {
    // parts of these run in the page
    files: ["e2e/**"],
    languageOptions: { globals: globals.browser },
  },
];
