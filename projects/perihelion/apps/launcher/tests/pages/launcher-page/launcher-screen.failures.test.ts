import { assert, describe, it } from '@effect/vitest';
import { ArchiveDamaged, DiskFull, type InstallFailure, LibraryUnusable, SourceUnknown, SourceUnreachable, VersionListUntrusted, VersionMissing } from '@microeinhundert/updates';
import { Array, Number, pipe, String, Struct } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { titleOf } from '#src/pages/launcher-page/screen-parts.ts';
import { commandsOf, screenOfFailure, screenOfRun, screenOfRunning, wordsOf } from '#tests/helpers/seen-screens.ts';

/**
 * What the cause of every failure says, which no screen may repeat to the person.
 */
const CAUSE_TEXT = 'ECONNRESET at socket 7';

/**
 * A failure of each kind, that of a build without a source first.
 */
const failures = (): readonly InstallFailure[] => {
  const cause = new Error(CAUSE_TEXT);

  return [
    SourceUnknown.make({}),
    SourceUnreachable.make({
      cause,
    }),
    VersionListUntrusted.make({
      cause,
    }),
    VersionMissing.make({}),
    DiskFull.make({
      missing: 1_500_000_000,
    }),
    ArchiveDamaged.make({
      cause,
    }),
    LibraryUnusable.make({
      cause,
    }),
  ];
};

describe('launcherScreen of something that has to be read', () => {
  it('offers to try again after every failure but that of a build without a source', () => {
    const screens = Array.map(failures(), screenOfFailure);

    assert.deepStrictEqual(Array.map(screens, commandsOf), [[], ['retry'], ['retry'], ['retry'], ['retry'], ['retry'], ['retry']]);
  });

  it('gives every failure words of its own on a page, with the light out and without its cause', () => {
    const screens = Array.map(failures(), screenOfFailure);
    const titles = Array.map(screens, titleOf);
    const words = Array.map(screens, wordsOf);

    assert.lengthOf(Array.dedupe(titles), 7);
    assert.lengthOf(Array.dedupe(words), 7);
    assert.notInclude(Array.join([...titles, ...words], ' '), CAUSE_TEXT);
    assert.deepStrictEqual(Array.dedupe(Array.map(screens, Struct.get('kind'))), ['page']);
    assert.deepStrictEqual(Array.dedupe(Array.map(screens, Struct.get('light'))), [
      {
        kind: 'outline',
      },
    ]);
  });

  it.each([
    {
      amount: '1.5 GB',
      missing: 1_500_000_000,
    },
    {
      amount: '1.6 GB',
      missing: 1_500_000_001,
    },
    {
      amount: '1.0 GB',
      missing: 999_990_000,
    },
    {
      amount: '0.1 MB',
      missing: 1,
    },
  ])('names the space that is missing, and never less: $amount', ({ amount, missing }) => {
    const screen = screenOfFailure(
      DiskFull.make({
        missing,
      }),
    );

    assert.include(wordsOf(screen), `The Stage needs ${amount} more on this disk.`);
  });

  it('shows the warning of flashing light, and no way to play, before the Show can', () => {
    const screen = screenOfRunning(false);

    assert.deepStrictEqual(commandsOf(screen), ['soften', 'flash', 'stop']);
    assert.propertyVal(screen, 'kind', 'page');
    assert.propertyVal(screen, 'tone', 'warning');
  });

  it('warns of seizures first, and promises no more of softened flashes than a lower risk', () => {
    const words = wordsOf(screenOfRunning(false));

    assert.match(words, /^Flashing lights can set off seizures in people with photosensitive epilepsy\./u);
    assert.include(words, 'up to 3 times a second');
    assert.include(words, 'That lowers the risk, but doesn’t remove it.');
  });

  it('gives every page a title of two lines, neither of which is longer than the room beside the words', () => {
    const screens = [...Array.map(failures(), screenOfFailure), screenOfRunning(false), screenOfRun(StageRun.cases.PortTaken.make({})), screenOfRun(StageRun.cases.VersionMismatch.make({}))];

    const lengths = pipe(
      screens,
      Array.flatMap(({ title }) => {
        return Array.ensure<string>(title);
      }),
      Array.map(String.length),
    );

    assert.lengthOf(lengths, 2 * screens.length);
    assert.isAtLeast(Number.ReducerMin.combineAll(lengths), 1);
    assert.isAtMost(Number.ReducerMax.combineAll(lengths), 19);
  });
});
