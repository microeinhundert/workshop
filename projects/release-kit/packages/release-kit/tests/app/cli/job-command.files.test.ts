import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Exit, Option } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { PUSH, runJobWith } from '#tests/helpers/job-command-runs.ts';
import { FILES_CONFIG } from '#tests/helpers/observed-files.ts';

/**
 * A Project of one file, which is packed on a self-hosted macOS runner.
 */
const MACOS_CONFIG: ReleaseConfigInput = {
  ...FILES_CONFIG,
  targets: [
    {
      files: [
        {
          builder: {
            runsOn: ['self-hosted', 'macOS'],
          },
          name: 'widgets-{version}-macos.tar.gz',
          pack: ['package.json'],
        },
      ],
      kind: 'files',
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
};

/**
 * Runs `release-kit job files` for `@acme/widgets` on a runner, writing into a folder.
 */
const runJobFiles = (runner: string, out: string) => {
  return runJobWith(MACOS_CONFIG, {
    env: PUSH,
    more: ['--target', '@acme/widgets', '--runner', runner, '--out', out],
    stage: 'files',
  });
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit job, for files on runners of their own', (it) => {
  it.effect('hands the files job a leg per target and runner, under the keys the workflow reads', () => {
    return Effect.gen(function* () {
      const run = yield* runJobWith(MACOS_CONFIG, {
        env: PUSH,
        more: [],
        stage: 'plan',
      });

      assert.deepStrictEqual(run.exit, Exit.void);
      assert.strictEqual(run.report.outputs.files, '[{"artifact":"release-kit-files-_40_acme_2f_widgets+macos+self-hosted","runner":["self-hosted","macOS"],"target":"@acme/widgets"}]');
    });
  });

  it.effect.each([
    {
      count: 1,
      runner: '["macos","self-hosted"]',
      title: 'builds the files of its runner, in whatever order its labels come',
    },
    {
      count: 0,
      runner: '["ubuntu-latest"]',
      title: 'builds nothing on a runner no file names',
    },
  ])('$title', ({ count, runner }) => {
    return Effect.gen(function* () {
      const out = yield* temporaryDirectory({}).pipe(Effect.orDie);

      const run = yield* runJobFiles(runner, out);

      const artifacts = yield* readArtifacts(out);
      assert.deepStrictEqual(run.exit, Exit.void);
      assert.lengthOf(artifacts, count);
    });
  });

  it.effect.each([
    {
      runner: 'macos-26',
    },
    {
      runner: '[]',
    },
    {
      runner: '[""]',
    },
  ])('refuses a runner that is no JSON list of labels: $runner', ({ runner }) => {
    return Effect.gen(function* () {
      const run = yield* runJobFiles(runner, 'files');

      assert.deepStrictEqual(failureTag(run.exit), Option.some('ShowHelp'));
    });
  });
});
