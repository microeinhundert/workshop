import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { type ProblemRow, problemsWith } from '#tests/helpers/config-references.ts';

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
    {
      fields: {
        targets: [
          {
            kind: 'npm',
            tag: 'widgets@{version}',
            workspace: '@acme/widgets',
          },
          {
            kind: 'pages',
            lanes: ['prod'],
            outputDirectory: 'dist',
            workspace: '@acme/widgets',
          },
        ],
      },
      problem: '`targets[1]` is tagged `@acme/widgets@{version}`, but `targets[0]`, which ships the same workspace, `widgets@{version}`: the targets of a workspace share one tag and one GitHub Release per version; give them the same `tag`',
      title: 'a site and a package of one workspace with tags of their own',
    },
  ])('finds $title', ({ fields, problem }) => {
    return Effect.gen(function* () {
      const problems = yield* problemsWith(fields);

      assert.deepStrictEqual(problems, [problem]);
    });
  });
});
