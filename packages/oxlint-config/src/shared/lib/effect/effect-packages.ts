/**
 * An Effect package whose `dual` helpers the generated helper tables list for `house/prefer-pipe`: the name it is
 * imported from and the prefix its helpers have in those tables (`AnthropicConfig.withClientTransform` of
 * `@effect/ai-anthropic` is `@effect/ai-anthropic/AnthropicConfig.withClientTransform`; those of `effect` have none).
 */
export interface HelperPackage {
  readonly name: string;
  readonly prefix: string;
}

/**
 * The Effect packages the workspace imports that define `dual` helpers, which the helper tables are generated from and
 * `house/prefer-pipe` reads them for. `effect` comes first. No other rule takes its package list from here.
 */
export const HELPER_PACKAGES: readonly HelperPackage[] = [
  {
    name: 'effect',
    prefix: '',
  },
  {
    name: '@effect/ai-anthropic',
    prefix: '@effect/ai-anthropic/',
  },
  {
    name: '@effect/platform-node',
    prefix: '@effect/platform-node/',
  },
];

/**
 * The packages whose sources are read to follow an alias into them without listing their own helpers
 * (`@effect/platform-node`'s `runMain` is the one of `@effect/platform-node-shared`, which is `effect`'s).
 */
export const ALIAS_PACKAGES: readonly string[] = ['@effect/platform-node-shared'];
