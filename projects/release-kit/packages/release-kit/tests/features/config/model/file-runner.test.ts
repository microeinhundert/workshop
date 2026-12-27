import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { comparableLabels, runnerOf, windowsLabel } from '#src/features/config/model/file-runner.ts';
import type { ReleaseFile } from '#src/features/config/model/release-files.ts';

/**
 * A release file of `@acme/widgets` with a builder.
 */
const fileOf = (builder: Pick<ReleaseFile, 'builder'>): ReleaseFile => {
  return {
    file: 'dist/widgets',
    name: 'widgets',
    ...builder,
  };
};

describe('The runner of a release file', () => {
  it.effect.each<{
    readonly builder: Pick<ReleaseFile, 'builder'>;
    readonly runner: Option.Option<readonly string[]>;
    readonly title: string;
  }>([
    {
      builder: {},
      runner: Option.none(),
      title: 'is none for a file the build job builds',
    },
    {
      builder: {
        builder: 'person',
      },
      runner: Option.none(),
      title: 'is none for a file a person builds',
    },
    {
      builder: {
        builder: {
          runsOn: 'macos-26',
        },
      },
      runner: Option.some(['macos-26']),
      title: 'is a list of the one label',
    },
    {
      builder: {
        builder: {
          runsOn: ['self-hosted', 'linux'],
        },
      },
      runner: Option.some(['self-hosted', 'linux']),
      title: 'has the labels as they are written',
    },
  ])('$title', ({ builder, runner }) => {
    return Effect.sync(() => {
      assert.deepStrictEqual(runnerOf(fileOf(builder)), runner);
    });
  });

  it('compares labels whatever their order, their case and their number', () => {
    assert.deepStrictEqual(comparableLabels(['self-hosted', 'Linux', 'ARM64', 'linux']), ['arm64', 'linux', 'self-hosted']);
  });

  it.effect.each([
    {
      isWindows: true,
      label: 'windows-latest',
    },
    {
      isWindows: true,
      label: 'windows-2025',
    },
    {
      isWindows: true,
      label: 'windows-11-arm',
    },
    {
      isWindows: true,
      label: 'Windows',
    },
    {
      isWindows: false,
      label: 'windows-cross',
    },
    {
      isWindows: false,
      label: 'ubuntu-latest',
    },
  ])('tells whether $label is a Windows runner: $isWindows', ({ isWindows, label }) => {
    return Effect.sync(() => {
      assert.deepStrictEqual(windowsLabel(['self-hosted', label]), isWindows ? Option.some(label) : Option.none());
    });
  });
});
