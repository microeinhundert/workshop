import { Array, Function, Option, pipe } from 'effect';

import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { AppFacts } from '#src/shared/api/app-manifest.ts';

/**
 * What an app of macOS has to say of itself to be the one a list means:
 * the identifier of its product, and what the list says of the Version.
 */
interface ExpectedFacts extends Pick<MacAppVersion, 'minimumSystem' | 'version'> {
  readonly identifier: string;
}

/**
 * One thing in which an app says something else of itself.
 */
interface FactDifference {
  readonly expected: string;
  /**
   * What the thing is called in a message.
   */
  readonly name: string;
  /**
   * What the app says, in words where it says nothing.
   */
  readonly said: string;
}

/**
 * Compares one thing, none where the app says what is expected.
 */
const differenceIn = (name: string, expected: string, stated: Option.Option<string>): Option.Option<FactDifference> => {
  if (Option.contains(stated, expected)) {
    return Option.none();
  }

  return Option.some({
    expected,
    name,
    said: Option.getOrElse(stated, Function.constant('not named')),
  });
};

/**
 * Everything in which an app says something else of itself than is expected, each
 * worded by the given words, in one line. It is none where there is nothing.
 */
export const wordDifferences = (expected: ExpectedFacts, stated: AppFacts, word: (difference: FactDifference) => string) => {
  return pipe(
    [differenceIn('identifier', expected.identifier, stated.identifier), differenceIn('version', expected.version, stated.version), differenceIn('minimum system', expected.minimumSystem, stated.minimumSystem)],
    Array.getSomes,
    Array.map(word),
    Option.liftPredicate(Array.isReadonlyArrayNonEmpty),
    Option.map(Array.join('; ')),
  );
};
