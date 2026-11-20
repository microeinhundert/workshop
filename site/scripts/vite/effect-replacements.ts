import { Array } from 'effect';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * ECMAScript, Web and Node.js globals that an Effect module replaces, each with the replacement to use
 * (CONVENTIONS.md, "Effect modules replace ECMAScript built-ins, Web APIs and Node.js APIs").
 */
export const RESTRICTED_GLOBALS = [
  { message: 'Decode and encode JSON through a Schema codec (Schema.fromJsonString).', name: 'JSON' },
  { message: 'Use HashMap or MutableHashMap from effect.', name: 'Map' },
  { message: 'Use HashSet or MutableHashSet from effect.', name: 'Set' },
  { message: 'Use DateTime, Clock and Duration from effect.', name: 'Date' },
  { message: 'Use Effect.sleep or a Schedule.', name: 'setTimeout' },
  { message: 'Use Effect.sleep or a Schedule.', name: 'clearTimeout' },
  { message: 'Use Effect.repeat with a Schedule.', name: 'setInterval' },
  { message: 'Use Effect.repeat with a Schedule.', name: 'clearInterval' },
  { message: 'Use Effect.yieldNow or Effect.sleep.', name: 'setImmediate' },
  { message: 'Use Effect.yieldNow or Effect.sleep.', name: 'queueMicrotask' },
  { message: 'Log with Effect.log* or write with Console from effect.', name: 'console' },
  { message: 'Use HttpClient from effect/http.', name: 'fetch' },
  { message: 'Use Aead and SecureRandom from effect/crypto.', name: 'crypto' },
  { message: 'Use Base64 from effect/encoding.', name: 'atob' },
  { message: 'Use Base64 from effect/encoding.', name: 'btoa' },
  { message: 'Read configuration with Config and run processes with effect/process.', name: 'process' },
  { message: 'Use Uint8Array with effect/encoding.', name: 'Buffer' },
  { message: 'Resolve paths with Path from effect.', name: '__dirname' },
  { message: 'Resolve paths with Path from effect.', name: '__filename' },
  { message: 'Import modules with ESM import declarations.', name: 'require' },
];

/**
 * Members of ECMAScript globals that an Effect module replaces. Globals that share their name with an Effect
 * module (`Array`, `Number`, `String`) are not listed, because the Effect import shadows them.
 */
export const RESTRICTED_PROPERTIES = [
  { message: 'Use Random from effect.', object: 'Math', property: 'random' },
  { message: 'Use Record.keys from effect.', object: 'Object', property: 'keys' },
  { message: 'Use Record.values from effect.', object: 'Object', property: 'values' },
  { message: 'Use Record.toEntries from effect.', object: 'Object', property: 'entries' },
  { message: 'Use Record.fromEntries from effect.', object: 'Object', property: 'fromEntries' },
  { message: 'Use Struct or an object spread from effect.', object: 'Object', property: 'assign' },
];

/**
 * The restricted globals reached through `globalThis`, which `no-restricted-globals` does not see.
 */
const GLOBAL_THIS_PROPERTIES = Array.map(RESTRICTED_GLOBALS, ({ message, name }) => {
  return { message, object: 'globalThis', property: name };
});

/**
 * Lint rules that forbid Node.js modules and the globals above in favor of Effect.
 */
export const EFFECT_REPLACEMENT_RULES: NonNullable<OxlintConfig['rules']> = {
  'eslint/no-restricted-globals': ['error', ...RESTRICTED_GLOBALS],
  'eslint/no-restricted-properties': ['error', ...RESTRICTED_PROPERTIES, ...GLOBAL_THIS_PROPERTIES],
  'import/no-nodejs-modules': 'error',
};

/**
 * Files where an external interface requires a native construct, each re-enabling the rules minus that construct.
 */
export const EFFECT_REPLACEMENT_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // Effect defines `Metric.MetricRegistry` as a native `Map`, so a test's fresh registry is constructed as one.
    files: ['tests/helpers/metric-registry.ts'],
    rules: {
      'eslint/no-restricted-globals': [
        'error',
        ...Array.filter(RESTRICTED_GLOBALS, ({ name }) => {
          return name !== 'Map';
        }),
      ],
    },
  },
  {
    // Test PNGs need synchronous deflate and CRC-32, which neither Effect nor purejsimage exposes.
    files: ['tests/helpers/png-images.ts'],
    rules: { 'import/no-nodejs-modules': ['error', { allow: ['node:zlib'] }] },
  },
];
