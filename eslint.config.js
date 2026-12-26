"use strict";
/* Run with: npx eslint@9.39.5 .   (no package.json on purpose: the game has no build step) */
const globals = (names) => Object.fromEntries(names.split(" ").map((name) => [name, "readonly"]));
const BROWSER = globals("window document navigator location performance console localStorage requestAnimationFrame cancelAnimationFrame " +
  "setTimeout clearTimeout setInterval clearInterval URLSearchParams URL Image fetch matchMedia screen devicePixelRatio HTMLElement Event " +
  "KeyboardEvent MouseEvent atob btoa TextEncoder TextDecoder Blob ImageData THREE");

const RULES = {
  "no-undef": "error",
  "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
  "no-redeclare": "error",
  "no-dupe-keys": "error",
  "no-dupe-args": "error",
  "no-dupe-class-members": "error",
  "no-dupe-else-if": "error",
  "no-duplicate-case": "error",
  "no-unreachable": "error",
  "no-func-assign": "error",
  "no-const-assign": "error",
  "no-self-assign": "error",
  "no-cond-assign": ["error", "except-parens"],
  "no-constant-condition": "error",
  "no-empty": "error",
  "no-fallthrough": "error",
  "no-sparse-arrays": "error",
  "no-unsafe-finally": "error",
  "no-unsafe-negation": "error",
  "no-implied-eval": "error",
  "no-eval": "error",
  "no-new-func": "error",
  "no-implicit-globals": "error",
  "no-loss-of-precision": "error",
  "getter-return": "error",
  "use-isnan": "error",
  "valid-typeof": "error",
  "eqeqeq": ["error", "always", { null: "ignore" }]
};

module.exports = [
  { ignores: ["**/*.min.js"] },
  { files: ["assets/js/**/*.js"],
    languageOptions: { ecmaVersion: 2020, sourceType: "script", globals: Object.assign({}, BROWSER, globals("globalThis module require")) },
    rules: RULES },
  { files: ["tests/*.js", "eslint.config.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "commonjs", globals: globals("__dirname console process setTimeout performance structuredClone URL Buffer TextDecoder") },
    rules: Object.assign({}, RULES, { "no-implicit-globals": "off" }) }
];
