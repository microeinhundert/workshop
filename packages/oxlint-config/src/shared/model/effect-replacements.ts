import { Array } from 'effect';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The Web Storage globals, whose getters and methods throw when the browser blocks site data or the quota is full.
 */
const STORAGE_GLOBALS = Array.map(['localStorage', 'sessionStorage'], (name) => {
  return {
    message: 'Web storage throws when the browser blocks site data or the quota is full; reach it only through a getter that the reading module runs inside `Effect.try`.',
    name,
  };
});

/**
 * ECMAScript, Web and Node.js globals that an Effect module replaces, each with the replacement to use, and the Web
 * Storage globals, which are read only through a wrapper that catches what they throw.
 */
export const RESTRICTED_GLOBALS = [
  ...STORAGE_GLOBALS,
  {
    message: 'Decode and encode JSON through a Schema codec (Schema.fromJsonString).',
    name: 'JSON',
  },
  {
    message: 'Use HashMap or MutableHashMap from effect.',
    name: 'Map',
  },
  {
    message: 'Use HashSet or MutableHashSet from effect.',
    name: 'Set',
  },
  {
    message: 'Use DateTime, Clock and Duration from effect.',
    name: 'Date',
  },
  {
    message: 'Use Effect.sleep or a Schedule.',
    name: 'setTimeout',
  },
  {
    message: 'Use Effect.sleep or a Schedule.',
    name: 'clearTimeout',
  },
  {
    message: 'Use Effect.repeat with a Schedule.',
    name: 'setInterval',
  },
  {
    message: 'Use Effect.repeat with a Schedule.',
    name: 'clearInterval',
  },
  {
    message: 'Use Effect.yieldNow or Effect.sleep.',
    name: 'setImmediate',
  },
  {
    message: 'Use Effect.yieldNow or Effect.sleep.',
    name: 'queueMicrotask',
  },
  {
    message: 'Log with Effect.log* or write with Console from effect.',
    name: 'console',
  },
  {
    message: 'Use HttpClient from effect/http.',
    name: 'fetch',
  },
  {
    message: 'Use Aead and SecureRandom from effect/crypto.',
    name: 'crypto',
  },
  {
    message: 'Use UrlParams from effect/http; decode them with Schema.RecordFromUrlParams.',
    name: 'URLSearchParams',
  },
  {
    message: 'Use Base64 from effect/encoding.',
    name: 'atob',
  },
  {
    message: 'Use Base64 from effect/encoding.',
    name: 'btoa',
  },
  {
    message: 'Read configuration with Config and run processes with effect/process.',
    name: 'process',
  },
  {
    message: 'Use Uint8Array with effect/encoding.',
    name: 'Buffer',
  },
  {
    message: 'Resolve paths with Path from effect.',
    name: '__dirname',
  },
  {
    message: 'Resolve paths with Path from effect.',
    name: '__filename',
  },
  {
    message: 'Import modules with ESM import declarations.',
    name: 'require',
  },
];

/**
 * Members of ECMAScript globals that an Effect module replaces. Oxlint matches the owner by its name alone, so a global
 * that shares its name with an Effect module (`Array`, `Number`, `String`) is not listed: `Number.max` of Effect would
 * be reported as the global's, and the global read as Effect exports it (`Array.Array.from`) would not. The house rules
 * tell the two apart (`referencePath` of `src/shared/lib/references.ts`).
 */
const RESTRICTED_PROPERTIES = [
  {
    message: 'Use Number.max from effect, or Number.ReducerMax.combineAll for more than two values.',
    object: 'Math',
    property: 'max',
  },
  {
    message: 'Use Number.min from effect, or Number.ReducerMin.combineAll for more than two values.',
    object: 'Math',
    property: 'min',
  },
  {
    message: 'Use Random from effect.',
    object: 'Math',
    property: 'random',
  },
  {
    message: 'Use Record.keys from effect.',
    object: 'Object',
    property: 'keys',
  },
  {
    message: 'Use Record.values from effect.',
    object: 'Object',
    property: 'values',
  },
  {
    message: 'Use Record.toEntries from effect.',
    object: 'Object',
    property: 'entries',
  },
  {
    message: 'Use Record.fromEntries from effect.',
    object: 'Object',
    property: 'fromEntries',
  },
  {
    message: 'Use Struct or an object spread from effect.',
    object: 'Object',
    property: 'assign',
  },
];

/**
 * The restricted globals reached through `globalThis`, which `no-restricted-globals` does not see.
 */
const GLOBAL_THIS_PROPERTIES = Array.map(RESTRICTED_GLOBALS, ({ message, name }) => {
  return {
    message,
    object: 'globalThis',
    property: name,
  };
});

/**
 * The Web Storage globals reached through `window`.
 */
const WINDOW_PROPERTIES = Array.map(STORAGE_GLOBALS, ({ message, name }) => {
  return {
    message,
    object: 'window',
    property: name,
  };
});

/**
 * Lint rules that forbid Node.js modules and the globals above in favor of Effect.
 */
export const EFFECT_REPLACEMENT_RULES: NonNullable<OxlintConfig['rules']> = {
  'eslint/no-restricted-globals': ['error', ...RESTRICTED_GLOBALS],
  'eslint/no-restricted-properties': ['error', ...RESTRICTED_PROPERTIES, ...GLOBAL_THIS_PROPERTIES, ...WINDOW_PROPERTIES],
  'import/no-nodejs-modules': 'error',
};
