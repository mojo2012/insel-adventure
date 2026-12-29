"use strict";
/* Run with: npx eslint@9.39.5 .   (no package.json on purpose: the game has no build step) */
const globals = (names) => Object.fromEntries(names.split(" ").map((name) => [name, "readonly"]));
const BROWSER = globals("window document navigator location performance console localStorage requestAnimationFrame cancelAnimationFrame " +
  "setTimeout clearTimeout setInterval clearInterval URLSearchParams URL Image fetch matchMedia screen devicePixelRatio HTMLElement Event " +
  "KeyboardEvent MouseEvent atob btoa TextEncoder TextDecoder Blob ImageData THREE");

/* Everything of ESLint that finds mistakes or detours; what is missing here is a question of style. */
const MORE = (
    "array-callback-return no-alert no-array-constructor no-async-promise-executor no-caller no-class-assign " +
  "no-compare-neg-zero no-constant-binary-expression no-constructor-return no-control-regex no-debugger no-delete-var " +
  "no-else-return no-empty-character-class no-empty-pattern no-ex-assign no-extend-native no-extra-bind no-extra-label " +
  "no-global-assign no-inner-declarations no-invalid-regexp no-irregular-whitespace no-iterator no-labels no-lone-blocks " +
  "no-lonely-if no-misleading-character-class no-new no-new-native-nonconstructor no-new-wrappers no-obj-calls " +
  "no-object-constructor no-octal no-octal-escape no-proto no-prototype-builtins no-script-url " +
  "no-sequences no-setter-return no-shadow-restricted-names no-template-curly-in-string no-this-before-super no-throw-literal " +
  "no-undef-init no-unexpected-multiline no-unneeded-ternary no-unreachable-loop no-unsafe-optional-chaining no-unused-labels " +
  "no-unused-private-class-members no-useless-backreference no-useless-call no-useless-catch no-useless-computed-key " +
  "no-useless-concat no-useless-constructor no-useless-escape no-useless-rename no-useless-return no-with default-case-last " +
  "default-param-last grouped-accessor-pairs prefer-promise-reject-errors radix require-yield symbol-description"
).split(" ");

/** @type {Record<string, any>} */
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
    /* const wherever it can be; let only for what changes, or for what others ask for before it is there. */
    "no-var": "error",
    "prefer-const": ["error", { ignoreReadBeforeAssign: true }],
    "eqeqeq": ["error", "always", { null: "ignore" }],
    /* Blocks are always formatted blocks, never one-liners. */
    "curly": ["error", "all"],
    "brace-style": ["error", "1tbs", { allowSingleLine: false }],
    "nonblock-statement-body-position": ["error", "below"],
    /* As .editorconfig says; the blocks that --fix makes get their indentation from this, too. */
    "indent": ["error", 4, { SwitchCase: 1 }],
    "no-tabs": "error",
    "no-trailing-spaces": "error",
    "eol-last": "error"
};
for (const rule of MORE) {
    RULES[rule] = "error";
}

module.exports = [
    { ignores: ["**/*.min.js", "assets/islands/**"] },
    { files: ["assets/js/**/*.js"],
        languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: Object.assign({}, BROWSER, globals("globalThis module require")) },
        rules: RULES },
    { files: ["tools/models/*-entry.js", "tools/three-webgpu/entry.js"], languageOptions: { ecmaVersion: 2022, sourceType: "module" }, rules: RULES },
    /* The smoke tests also hold code that runs in the page. */
    { files: ["tools/*.js", "tools/models/{export,pack,three}.js"],
        languageOptions: { ecmaVersion: 2022, sourceType: "commonjs", globals: Object.assign({}, BROWSER, globals("globalThis InselAdventure InselAdventureGame WebGL2RenderingContext BroadcastChannel Storage addEventListener "+
      "__dirname __filename process Buffer structuredClone")) },
        rules: Object.assign({}, RULES, { "no-implicit-globals": "off" }) },
    { files: ["tests/*.js", "eslint.config.js"],
        languageOptions: { ecmaVersion: 2022, sourceType: "commonjs", globals: globals("__dirname console process setTimeout performance structuredClone URL Buffer TextDecoder") },
        rules: Object.assign({}, RULES, { "no-implicit-globals": "off" }) }
];
