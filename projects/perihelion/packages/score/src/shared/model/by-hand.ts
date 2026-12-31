import { DeskName } from '@microeinhundert/perihelion-remote-control';
import { Array, HashSet, Record, Schema, String, Struct, Tuple } from 'effect';

import { type DocumentPath, type Refusal, refusalsOf, refusedBy, refusedUnless } from '#src/shared/model/refusal.ts';
import { saidRefusals } from '#src/shared/model/said-values.ts';

/**
 * The most names of a kind that a Score remembers.
 */
const MOST_NAMES = 256;

/**
 * A list of names of one kind.
 */
const namesOf = (description: string) => {
  return Schema.Array(DeskName)
    .check(Schema.isMaxLength(MOST_NAMES))
    .annotate({
      description,
    })
    .pipe(Schema.optionalKey);
};

/**
 * The names of the lists that both the changed and the removed names have.
 */
const COMMAND_NAMES = {
  colourPresets: 'ColourPresets',
  drawings: 'Drawings',
  screenPresets: 'ScreenPresets',
} as const satisfies { readonly [Key in 'colourPresets' | 'drawings' | 'screenPresets']: string };

/**
 * What a person changed of what is the JSON of the Stage's commands, which has no place for a mark.
 */
const Changed = Schema.Struct({
  colourPresets: namesOf('The colour presets.'),
  drawings: namesOf('The drawings.'),
  screenPresets: namesOf('The screen presets.'),
}).pipe(Schema.encodeKeys(COMMAND_NAMES));

/**
 * What a person removed from the Score.
 */
const Removed = Schema.Struct({
  colourPresets: namesOf('The colour presets.'),
  drawings: namesOf('The drawings.'),
  looks: namesOf('The Looks.'),
  positions: namesOf('The stored positions.'),
  screenPresets: namesOf('The screen presets.'),
}).pipe(
  Schema.encodeKeys({
    ...COMMAND_NAMES,
    looks: 'Looks',
    positions: 'Positions',
  }),
);

/**
 * What a person removed from the Score.
 */
type Removed = typeof Removed.Type;

/**
 * What a person changed and removed, by name.
 */
export const ByHand = Schema.Struct({
  changed: Changed.annotate({
    description: 'The presets and drawings that a person changed. A program that writes Scores leaves them as they are.',
  }).pipe(Schema.optionalKey),
  removed: Removed.annotate({
    description: 'The names of what a person removed. A program that writes Scores brings nothing of that kind under them.',
  }).pipe(Schema.optionalKey),
}).pipe(
  Schema.encodeKeys({
    changed: 'Changed',
    removed: 'Removed',
  }),
);

/**
 * Something with a name.
 */
interface Named {
  readonly name: string;
}

/**
 * What a Score brings under a name, by kind, and what a person did to it.
 */
export interface Marked {
  readonly byHand?: typeof ByHand.Type;
  readonly colourPresets: readonly Named[];
  readonly drawings: readonly Named[];
  readonly looks: readonly Named[];
  readonly positions: readonly Named[];
  readonly screenPresets: readonly Named[];
}

/**
 * A list of names, what the Score brings of their kind, and where the list stands.
 */
interface NameList {
  readonly brought: readonly Named[];
  readonly names: readonly string[];
  readonly path: DocumentPath;
}

/**
 * The lists of the names that a person changed or removed. Each
 * kind that has a list of changed names has one of removed.
 */
const listsOf = (score: Marked, field: 'changed' | 'removed'): readonly NameList[] => {
  const brought = Struct.pick(score, ['colourPresets', 'drawings', 'looks', 'positions', 'screenPresets']);
  const lists: Removed = score.byHand?.[field] ?? {};

  return Array.map(Record.toEntries(brought), ([kind, held]) => {
    return {
      brought: held,
      names: lists[kind] ?? [],
      path: ['byHand', field, kind],
    };
  });
};

/**
 * The names of a list that stand in it before.
 */
const repeatedRefusals = ({ names, path }: NameList): readonly Refusal[] => {
  const [, refusals] = Array.mapAccum(names, HashSet.empty<string>(), (before, name, index) => {
    const small = String.toLowerCase(name);

    const refused = refusedUnless(
      !HashSet.has(before, small),
      refusedBy('one-name-once', {
        issue: `the name ${name} is given twice: each is named once, capitals aside`,
        path: [...path, index],
      }),
    );

    return Tuple.make(HashSet.add(before, small), refused);
  });

  return Array.getSomes(refusals);
};

/**
 * The names of a list that the Score brings, or does not bring, where it should be the other way.
 */
const heldRefusals = ({ brought, names, path }: NameList, isBroughtWanted: boolean) => {
  const known = HashSet.fromIterable(
    Array.map(brought, ({ name }) => {
      return String.toLowerCase(name);
    }),
  );

  return refusalsOf(names, (name, index) => {
    const at = [...path, index];

    const refusal = isBroughtWanted
      ? refusedBy('changed-names-are-there', {
          issue: `a person changed ${name}, and the Score does not bring it`,
          path: at,
        })
      : refusedBy('removed-names-are-gone', {
          issue: `a person removed ${name}, and the Score brings it`,
          path: at,
        });

    return refusedUnless(HashSet.has(known, String.toLowerCase(name)) === isBroughtWanted, refusal);
  });
};

/**
 * What is wrong with the names that a person changed or removed.
 */
export const byHandRefusals = (score: Marked): readonly Refusal[] => {
  const changed = listsOf(score, 'changed');
  const removed = listsOf(score, 'removed');

  return [
    ...saidRefusals(score.byHand ?? [], ['byHand']),
    ...Array.flatMap([...changed, ...removed], repeatedRefusals),
    ...Array.flatMap(changed, (list) => {
      return heldRefusals(list, true);
    }),
    ...Array.flatMap(removed, (list) => {
      return heldRefusals(list, false);
    }),
  ];
};
