import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { encodeFileLegs, fileLegs, filesOfBuildJob, filesOnRunner } from '#src/features/steps/model/files-legs.ts';
import { FILE_RELEASE } from '#tests/helpers/observed-files.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { RUNNERS_CONFIG } from '#tests/helpers/runner-files.ts';

/**
 * The release of `@acme/widgets` 1.3.0 that lacks every file of {@link RUNNERS_CONFIG}.
 */
const WHOLE_RELEASE = {
  ...FILE_RELEASE,
  files: ['schema.json', 'widgets-1.3.0-macos.tar.gz', 'manual.pdf'],
};

/**
 * {@link RUNNERS_CONFIG} with a file per given runner in place of its own.
 */
const withRunners = (runners: readonly (readonly [string, ...string[]])[]): ReleaseConfigInput => {
  return {
    ...RUNNERS_CONFIG,
    targets: [
      {
        files: Array.map(runners, (runsOn, place) => {
          return {
            builder: {
              runsOn,
            },
            file: `dist/${place}`,
            name: `widgets-${place}`,
          };
        }),
        kind: 'files',
        workspace: '@acme/widgets',
      },
    ],
  };
};

/**
 * The files matrix of a release that lacks a file of every given runner.
 */
const legsOf = Effect.fnUntraced(function* (runners: readonly (readonly [string, ...string[]])[]) {
  const config = yield* decodedConfig(withRunners(runners));

  return fileLegs(config, [
    {
      ...FILE_RELEASE,
      files: Array.map(runners, (_runner, place) => {
        return `widgets-${place}`;
      }),
    },
  ]);
});

describe('The files matrix', () => {
  it.effect('has a job per target and runner, each with an artifact named after them', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(RUNNERS_CONFIG);

      const legs = fileLegs(config, [WHOLE_RELEASE]);

      assert.deepStrictEqual(legs, [
        {
          artifact: 'release-kit-files-_40_acme_2f_widgets+linux+self-hosted',
          runner: ['self-hosted', 'Linux'],
          target: '@acme/widgets',
        },
        {
          artifact: 'release-kit-files-_40_acme_2f_widgets+macos-26',
          runner: ['macos-26'],
          target: '@acme/widgets',
        },
      ]);
    });
  });

  it.effect('is an empty list where no file names a runner, which starts no job', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(RUNNERS_CONFIG);

      const text = yield* encodeFileLegs(
        fileLegs(config, [
          {
            ...WHOLE_RELEASE,
            files: ['schema.json'],
          },
        ]),
      );

      assert.strictEqual(text, '[]');
    });
  });

  it.effect('has no job for a runner whose files the draft has already', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(RUNNERS_CONFIG);

      const legs = fileLegs(config, [
        {
          ...WHOLE_RELEASE,
          files: ['manual.pdf'],
        },
      ]);

      assert.deepStrictEqual(Array.map(legs, Struct.get('runner')), [['self-hosted', 'Linux']]);
    });
  });

  it.effect('has one job for the files of one runner, however its labels are written', () => {
    return Effect.gen(function* () {
      const legs = yield* legsOf([
        ['self-hosted', 'Linux'],
        ['linux', 'self-hosted'],
      ]);

      assert.deepStrictEqual(Array.map(legs, Struct.get('runner')), [['self-hosted', 'Linux']]);
    });
  });

  it.effect.each<{
    readonly runners: readonly (readonly [string, ...string[]])[];
    readonly title: string;
  }>([
    {
      runners: [['a+b'], ['a', 'b']],
      title: 'a label that holds the separator and two labels',
    },
    {
      runners: [['a b'], ['a_20_b']],
      title: 'a label that needs an escape and one written as the escape',
    },
    {
      runners: [['a/b'], ['a:b'], ['a-b']],
      title: 'labels that differ in a character GitHub refuses',
    },
  ])('names the artifacts of two runners apart: $title', ({ runners }) => {
    return Effect.gen(function* () {
      const legs = yield* legsOf(runners);

      const names = Array.map(legs, Struct.get('artifact'));
      assert.lengthOf(Array.dedupe(names), runners.length);
      assert.isTrue(
        Array.every(names, (name) => {
          return /^[a-z0-9.+_-]+$/u.test(name);
        }),
      );
    });
  });

  it.effect('leaves the files with no runner of their own to the build job, and gives each files job those of its runner', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(RUNNERS_CONFIG);

      const build = filesOfBuildJob(config, [WHOLE_RELEASE]);

      const macos = filesOnRunner(config, [WHOLE_RELEASE], {
        runner: ['macos-26'],
        target: '@acme/widgets',
      });

      const linux = filesOnRunner(config, [WHOLE_RELEASE], {
        runner: ['linux', 'self-hosted'],
        target: '@acme/widgets',
      });

      assert.deepStrictEqual(Array.map([...build, ...macos, ...linux], Struct.get('files')), [['schema.json'], ['widgets-1.3.0-macos.tar.gz'], ['manual.pdf']]);
    });
  });

  it.effect('gives a files job no file of another target', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(RUNNERS_CONFIG);

      const releases = filesOnRunner(config, [WHOLE_RELEASE], {
        runner: ['macos-26'],
        target: '@acme/gadgets',
      });

      assert.deepStrictEqual(releases, []);
    });
  });

  it.effect('leaves a file the configuration no longer names to the build job, which refuses it', () => {
    return Effect.gen(function* () {
      const config = yield* decodedConfig(RUNNERS_CONFIG);

      const releases = filesOfBuildJob(config, [
        {
          ...WHOLE_RELEASE,
          files: ['gone.txt'],
        },
      ]);

      assert.deepStrictEqual(Array.map(releases, Struct.get('files')), [['gone.txt']]);
    });
  });
});
