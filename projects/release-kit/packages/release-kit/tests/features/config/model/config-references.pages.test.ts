import { assert, describe, it } from '@effect/vitest';
import { Effect, Struct } from 'effect';

import { configProblems } from '#src/features/config/model/config-references.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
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

describe('Config references of Pages targets', () => {
  it.effect.each<ProblemRow>([
    {
      fields: {
        targets: [
          {
            kind: 'pages',
            lanes: ['prod', 'staging'],
            outputDirectory: 'dist',
            workspace: '@acme/site',
          },
        ],
      },
      problem: "`targets[0].lanes` names `staging`, a `push` lane, which a Pages target declines: Pages deploys a release's site build, which a snapshot has none of; remove it",
      title: 'a Pages target that names a snapshot lane',
    },
    {
      fields: {
        targets: [
          {
            kind: 'pages',
            outputDirectory: 'dist',
            workspace: '@acme/site',
          },
        ],
      },
      problem: '`targets[0]` carries the lanes next, prod, but a Pages target deploys the one site GitHub Pages serves: name one of them in `targets[0].lanes`',
      title: 'a Pages target that carries more than one lane',
    },
    {
      fields: {
        targets: [
          {
            kind: 'pages',
            lanes: ['prod'],
            outputDirectory: 'dist',
            workspace: '@acme/site',
          },
          {
            kind: 'pages',
            lanes: ['prod'],
            outputDirectory: 'dist',
            workspace: '@acme/docs',
          },
        ],
      },
      problem: '`targets[1]` is a second Pages target, but GitHub Pages serves one site per repository: release one site per repository, and remove the other',
      title: 'two Pages targets',
    },
  ])('finds $title', ({ fields, problem }) => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith(fields);

      assert.deepStrictEqual(problems, [problem]);
    });
  });
});
