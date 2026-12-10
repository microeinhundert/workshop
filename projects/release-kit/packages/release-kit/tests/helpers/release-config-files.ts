import { Effect, Schema } from 'effect';

import { type ReleaseConfigInput, ReleaseConfigSchema } from '#src/features/config/model/release-config.ts';

/**
 * A valid release configuration: one npm target on a `prod` lane fed by releases, a `next` lane promoted after it and a
 * `staging` lane of pushes to `main`.
 */
export const VALID_CONFIG: ReleaseConfigInput = {
  lanes: {
    next: {
      after: 'prod',
      approval: true,
      source: 'release',
    },
    prod: {
      approval: true,
      source: 'release',
    },
    staging: {
      approval: false,
      source: {
        push: {
          branches: ['main'],
        },
      },
      verify: true,
    },
  },
  name: 'widgets',
  targets: [
    {
      kind: 'npm',
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
};

/**
 * {@link VALID_CONFIG} with its npm target naming the secret `WIDGETS_NPM` for its token.
 */
export const NAMED_SECRET_CONFIG: ReleaseConfigInput = {
  ...VALID_CONFIG,
  targets: [
    {
      kind: 'npm',
      secrets: {
        npmToken: 'WIDGETS_NPM',
      },
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
};

/**
 * Decodes a configuration as it is written.
 */
const decodeConfig = Schema.decodeUnknownEffect(ReleaseConfigSchema);

/**
 * A configuration as it is written (or a partial override of one), decoded; a fixture that does not decode is a broken
 * test, so it dies.
 */
export const decodedConfig = (config: Schema.Json) => {
  return decodeConfig(config).pipe(Effect.orDie);
};

/**
 * JSON as text, for the default export of a configuration module or a manifest.
 */
export const encodeJsonText = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The text of a `release.config.ts` that default-exports the given value, as `defineConfig` would return it; a value
 * that does not encode is a broken test, so it dies.
 */
export const configModuleText = Effect.fn('configModuleText')(function* (config: Schema.Json) {
  const json = yield* encodeJsonText(config).pipe(Effect.orDie);

  return `export default ${json};\n`;
});
