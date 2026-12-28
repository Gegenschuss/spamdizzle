// Nur Regeln, hinter denen echte Fehler stecken. Braucht außer eslint nichts.
const names = `AbortController AbortSignal AudioContext Blob CustomEvent DOMParser Event EventTarget FormData Image IntersectionObserver Intl Path2D URL URLSearchParams ResizeObserver Response addEventListener cancelAnimationFrame
  clearInterval clearTimeout devicePixelRatio dispatchEvent console document fetch getComputedStyle history innerHeight innerWidth location matchMedia performance removeEventListener
  requestAnimationFrame btoa crypto CSSStyleSheet MutationObserver NodeFilter sessionStorage structuredClone localStorage navigator scrollTo setInterval setTimeout window`;
const rules = `array-callback-return constructor-super eqeqeq for-direction getter-return no-async-promise-executor no-class-assign no-compare-neg-zero no-cond-assign
  no-const-assign no-constant-binary-expression no-constant-condition no-debugger no-dupe-args no-dupe-class-members no-dupe-else-if no-dupe-keys no-duplicate-case
  no-empty-pattern no-eval no-ex-assign no-fallthrough no-func-assign no-global-assign no-implied-eval no-import-assign no-loss-of-precision no-new-func
  no-obj-calls no-redeclare no-script-url no-self-assign no-self-compare no-sparse-arrays no-template-curly-in-string no-this-before-super no-undef
  no-unmodified-loop-condition no-unreachable no-unreachable-loop no-unsafe-finally no-unsafe-negation no-unsafe-optional-chaining no-unused-vars
  no-useless-backreference no-useless-catch use-isnan valid-typeof`;

export default [{
  files: ["**/*.js"],
  languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: Object.fromEntries(names.split(/\s+/).map(name => [name, "readonly"])) },
  rules: Object.fromEntries(rules.split(/\s+/).map(rule => [rule, "error"])),
}];
