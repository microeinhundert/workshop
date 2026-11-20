import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The Studio's house rules (the `studio` plugin in `tooling/lint/`), every one enabled as an error.
 */
export const HOUSE_RULES: NonNullable<OxlintConfig['rules']> = {
  'studio/effect-fn-span-name': 'error',
  'studio/hexagonal-architecture': 'error',
  'studio/no-array-filter-map': 'error',
  'studio/no-catch-cause': 'error',
  'studio/no-chained-type-assertions': 'error',
  'studio/no-conditional-empty-object-spread': 'error',
  'studio/no-detached-effect-run': 'error',
  'studio/no-effect-promise': 'error',
  'studio/no-encoded-failure-cause': 'error',
  'studio/no-fork-in-layer': 'error',
  'studio/no-inline-codec': 'error',
  'studio/no-instanceof': 'error',
  'studio/no-known-value-widening': 'error',
  'studio/no-manual-effect-error-tag': 'error',
  'studio/no-manual-tag-comparison': 'error',
  'studio/no-manual-tagged-construction': 'error',
  'studio/no-module-mocking': 'error',
  'studio/no-mutation': 'error',
  'studio/no-object-parameters': 'error',
  'studio/no-reduce-accumulator-copy': 'error',
  'studio/no-redundant-test-services': 'error',
  'studio/no-reflect-apply': 'error',
  'studio/no-reflect-get': 'error',
  'studio/no-return-ternary': 'error',
  'studio/no-runtime-typeof': 'error',
  'studio/no-service-constructor-imports': 'error',
  'studio/no-shape-in-symbol-names': 'error',
  'studio/no-unknown-parameters': 'error',
  'studio/no-unknown-returns': 'error',
  'studio/no-unknown-type-aliases': 'error',
  'studio/no-unsafe-dictionary-type': 'error',
  // The `*Unsafe` APIs that must act outside a runtime, each with its reason.
  'studio/no-unsafe-effect-apis': [
    'error',
    {
      allow: [
        // A reading the polling schedule already took from the clock, turned into a DateTime without reading the clock again.
        'DateTime.makeUnsafe',
        // Error bodies are acyclic data without BigInts, which JSON always serializes.
        'HttpServerResponse.jsonUnsafe',
        // The memo map the runtime and the Effect HTTP handlers share exists before either is built.
        'Layer.makeMemoMapUnsafe',
        // The isolate-wide codec permit exists before any runtime; it is only taken through `withCodecPermit`.
        'Semaphore.makeUnsafe',
      ],
    },
  ],
  // Enabled for tests below; the page's registry and the server's dehydration own their registries.
  'studio/no-unscoped-atom-registry': 'off',
  // Enabled for tests below; source has no spies to ban.
  'studio/no-vitest-spies': 'off',
  'studio/no-widen-then-assert': 'error',
  'studio/prefer-effect-match': 'error',
  'studio/readonly-types': 'error',
  'studio/require-block-comments': 'error',
  'studio/require-child-process-force-kill': 'error',
  'studio/require-readable-spacing': 'error',
  'studio/require-safety-comment-for-type-assertion': 'error',
  'studio/require-service-of': 'error',
};

/**
 * Where a house rule does not apply, each with its reason.
 */
export const HOUSE_RULE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    files: ['scripts/**', 'tooling/**', 'vite.config.ts'],
    rules: {
      // Local tooling has no application runtime: each script and build step runs its own effects.
      'studio/no-detached-effect-run': 'off',
      'studio/no-effect-promise': 'off',
      // Tooling failures never cross a wire, so their causes may encode.
      'studio/no-encoded-failure-cause': 'off',
    },
  },
  {
    files: ['tests/**'],
    rules: {
      // A test runs foreign callbacks of its stubs itself and awaits the Worker's Promises; a rejection fails the test.
      'studio/no-detached-effect-run': 'off',
      'studio/no-effect-promise': 'off',
      // A test builds the codec of the one value it encodes or decodes where it reads best.
      'studio/no-inline-codec': 'off',
      // Fixtures build fixed instants and read test-owned state synchronously.
      'studio/no-unsafe-effect-apis': 'off',
      'studio/no-unscoped-atom-registry': 'error',
      'studio/no-vitest-spies': 'error',
    },
  },
  {
    // Server rendering runs in Node here, where `EventTarget` accepts look-alike abort signals that workerd rejects.
    // The test makes Node as strict as workerd by patching the platform prototype; no seam of the code under test
    // reaches it, and the Workers pool of Vitest does not support this Vitest version.
    files: ['tests/app/http/studio-router.page-rendering.test.ts'],
    rules: {
      'studio/no-vitest-spies': 'off',
    },
  },
  {
    // The browser has no application runtime: these entry points start the page's effects.
    files: ['src/app/ui/entry.ts', 'src/app/ui/module-loader.ts', 'src/shared/ui/component-programs.ts'],
    rules: {
      'studio/no-detached-effect-run': 'off',
    },
  },
  {
    // The HTTP boundary reports every cause of a request and answers with the opaque 500.
    files: ['src/app/http/effect-boundary.ts'],
    rules: {
      'studio/no-catch-cause': 'off',
    },
  },
];
