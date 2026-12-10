import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema, Struct } from 'effect';

import { configProblems } from '#src/features/config/model/config-references.ts';
import { type ReleaseConfigInput, ReleaseConfigSchema } from '#src/features/config/model/release-config.ts';
import { decodedConfig, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * The problems of a configuration that differs from the valid one by the given fields.
 */
const problemsWith = (fields: Partial<ReleaseConfigInput>) => {
  return Effect.map(decodedConfig(Struct.assign(VALID_CONFIG, fields)), configProblems);
};

/**
 * A row of the table: a configuration's differing fields and the one problem found in it.
 */
interface ProblemRow {
  readonly fields: Partial<ReleaseConfigInput>;
  readonly problem: string;
  readonly title: string;
}

describe('Config references of npm token secrets', () => {
  it.effect.each<ProblemRow>([
    {
      fields: {
        targets: [
          {
            kind: 'npm',
            secrets: {
              npmToken: 'WIDGETS_NPM',
            },
            workspace: '@acme/widgets',
          },
          {
            kind: 'npm',
            secrets: {
              npmToken: 'GADGETS_NPM',
            },
            workspace: '@acme/gadgets',
          },
        ],
      },
      problem: '`targets[1].secrets.npmToken` is `GADGETS_NPM`, but `targets[0]` reads `WIDGETS_NPM`: the release job holds one npm token for every target of a Project; name the same secret in every npm target, or split them into Projects',
      title: 'two npm targets naming different token secrets',
    },
    {
      fields: {
        targets: [
          {
            kind: 'npm',
            secrets: {
              npmToken: 'WIDGETS_NPM',
            },
            workspace: '@acme/widgets',
          },
          {
            kind: 'npm',
            workspace: '@acme/gadgets',
          },
        ],
      },
      problem: '`targets[1].secrets.npmToken` is `NPM_TOKEN`, but `targets[0]` reads `WIDGETS_NPM`: the release job holds one npm token for every target of a Project; name the same secret in every npm target, or split them into Projects',
      title: 'an npm target naming a token secret beside one naming none',
    },
  ])('finds $title', ({ fields, problem }) => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith(fields);

      assert.deepStrictEqual(problems, [problem]);
    });
  });

  it.effect('finds no problem where every npm target names the same token secret', () => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith({
        targets: [
          {
            kind: 'npm',
            secrets: {
              npmToken: 'SHARED_NPM',
            },
            workspace: '@acme/widgets',
          },
          {
            kind: 'npm',
            secrets: {
              npmToken: 'SHARED_NPM',
            },
            workspace: '@acme/gadgets',
          },
        ],
      });

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('refuses a token secret name GitHub does not take', () => {
    return Effect.gen(function* () {
      const decoded = Schema.decodeUnknownEffect(ReleaseConfigSchema)(
        Struct.assign(VALID_CONFIG, {
          targets: [
            {
              kind: 'npm',
              secrets: {
                npmToken: 'MY-TOKEN',
              },
              workspace: '@acme/widgets',
            },
          ],
        }),
      );

      const error = yield* decoded.pipe(Effect.flip, Effect.orDie);

      assert.include(error.message, 'A GitHub secret name');
    });
  });
});
