import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Array, Function, Option, Schema, Struct } from 'effect';

import { isRefused, type VersionHistory } from '#src/features/install/model/version-history.ts';
import { emptyLibrary, nextOf, outdatedIn, type VersionLibrary, withFailed, withInstalled, withoutVersions, withRunning, withWorkingVersion } from '#src/features/install/model/version-library.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * One of a few Versions, so that what is known of them often is of the installed ones.
 */
const FewNumbers = Schema.Literals(['1.0.0', '1.1.0', '1.2.0-rc.1', '1.2.0', '1.10.0']);

/**
 * Some of them, in any order.
 */
const SomeNumbers = Schema.Array(FewNumbers);

/**
 * What is known of them, whether any app could have come to know it or not: a file may be of an older app.
 */
const AnyHistory = Schema.Struct({
  refused: SomeNumbers,
  tried: SomeNumbers,
  working: SomeNumbers,
});

/**
 * A library of installed Versions and what is known of them.
 */
const libraryOf = (numbers: readonly string[], history: typeof AnyHistory.Type): VersionLibrary => {
  const toNumbers = Array.map((number: string) => {
    return VersionNumber.make(number);
  });

  const known: VersionHistory = {
    damaged: [],
    refused: toNumbers(history.refused),
    tried: toNumbers(history.tried),
    working: toNumbers(history.working),
  };

  const installed = Array.map(toNumbers(Array.dedupe(numbers)), (version) => {
    return {
      executable: `/versions/${version}/content/Viewer`,
      version,
    };
  });

  return withInstalled(
    {
      ...emptyLibrary(true),
      history: known,
    },
    installed,
  );
};

/**
 * The numbers of the installed Versions of a library.
 */
const numbersOf = ({ installed }: VersionLibrary) => {
  return Array.map(installed, Struct.get('version'));
};

describe('What an installation knows of its Versions', () => {
  it.prop('always leaves one to start, whichever start fails', [Schema.NonEmptyArray(FewNumbers), AnyHistory], ([numbers, history]) => {
    const library = libraryOf(numbers, history);

    const after = Array.reduce(numbersOf(library), library, (current) => {
      return Option.match(nextOf(current), {
        onNone: Function.constant(current),
        onSome: ({ version }) => {
          return withFailed(current, version);
        },
      });
    });

    return Option.isSome(nextOf(library)) && Option.isSome(nextOf(after));
  });

  it.prop('starts none that was refused while there is another', [Schema.NonEmptyArray(FewNumbers), AnyHistory], ([numbers, history]) => {
    const library = libraryOf(numbers, history);

    const isEachRefused = Array.every(library.installed, ({ version }) => {
      return isRefused(library.history, version);
    });

    const isNextRefused = Option.exists(nextOf(library), ({ version }) => {
      return isRefused(library.history, version);
    });

    return isNextRefused === isEachRefused;
  });

  it.prop('removes neither the Version that works nor one that runs, and leaves one to start', [Schema.NonEmptyArray(FewNumbers), FewNumbers, AnyHistory], ([numbers, runs, history]) => {
    const running = VersionNumber.make(runs);
    const library = withRunning(libraryOf([...numbers, runs], history), running);
    const working = VersionNumber.make(numbers[0]);
    const worked = withWorkingVersion(library, working);
    const after = withoutVersions(worked, outdatedIn(worked, numbersOf(worked), working));
    const lost = Array.difference([working, running], numbersOf(after));

    const isNextRefused = Option.exists(nextOf(after), ({ version }) => {
      return isRefused(after.history, version);
    });

    return Array.isArrayEmpty(lost) && !isNextRefused;
  });

  it('goes back to the newest of those that have worked', () => {
    const library = libraryOf(['1.0.0', '1.1.0', '1.2.0', '1.10.0'], {
      refused: ['1.10.0'],
      tried: [],
      working: ['1.0.0', '1.1.0'],
    });

    assertSome(Option.map(nextOf(library), Struct.get('version')), VersionNumber.make('1.1.0'));
    assert.strictEqual(library.installed.length, 4);
  });
});
