import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { staticKeyName, staticString } from './static-name.ts';

/**
 * Which operand of a merge governs how long it reads: `'both'` reads both to their ends, `'left'` reads until the first
 * operand ends, `'right'` until the second ends.
 */
export type Halt = 'both' | 'left' | 'right';

/**
 * The halt strategies a merge may be given that read to a known end. `'either'` is left out: it stops when whichever
 * operand ends first.
 */
const HALTS: readonly string[] = ['both', 'left', 'right'];

/**
 * Whether a string names a halt that governs by operand.
 */
const isHalt = (text: string): text is Halt => {
  return Array.contains(HALTS, text);
};

/**
 * The halt a `haltStrategy` value written as a literal names; none for `'either'` and any value the tree does not show.
 */
const literalHalt = (value: ESTree.Node): Option.Option<Halt> => {
  return Option.filter(staticString(value), isHalt);
};

/**
 * The value of the option `haltStrategy` an object member sets; none for any other member.
 */
const haltStrategyValue = (member: ESTree.ObjectExpression['properties'][number]): Option.Option<ESTree.Node> => {
  return Match.value(member).pipe(
    Match.discriminator('type')('Property', (property) => {
      return Option.liftPredicate(property.value, () => {
        return Option.contains(staticKeyName(property), 'haltStrategy');
      });
    }),
    Match.orElse(Option.none<ESTree.Node>),
  );
};

/**
 * Whether an object member is written out: a property with a static name, not a spread or a computed key.
 */
const isShown = (member: ESTree.ObjectExpression['properties'][number]): boolean => {
  return member.type === 'Property' && Option.isSome(staticKeyName(member));
};

/**
 * The halt of an object of merge options: `'both'` with no `haltStrategy`, the halt the one `haltStrategy` names;
 * none when a member is not written out or the value is not a halt the rule follows.
 */
const objectHalt = (options: ESTree.ObjectExpression): Option.Option<Halt> => {
  if (!Array.every(options.properties, isShown)) {
    return Option.none();
  }

  const values = Array.flatMap(options.properties, (member) => {
    return Option.toArray(haltStrategyValue(member));
  });

  if (Array.isReadonlyArrayEmpty(values)) {
    return Option.some('both');
  }

  return pipe(
    Array.head(values),
    Option.filter(() => {
      return Predicate.isTupleOf(values, 1);
    }),
    Option.flatMap(literalHalt),
  );
};

/**
 * The halt of the options of a `Stream.merge`: `'both'` with no options, what an object of options names. None for
 * options the tree does not show (a variable, a spread, a computed key, a `haltStrategy` that is no literal) and for
 * `'either'`, which are not shown to read the stream that matters to its end, so they do not count.
 */
export const mergeHalt = (options: Option.Option<ESTree.Argument>): Option.Option<Halt> => {
  return Option.match(options, {
    onNone: Function.constant(Option.some<Halt>('both')),
    onSome: (argument) => {
      return Match.value(argument).pipe(Match.discriminator('type')('ObjectExpression', objectHalt), Match.orElse(Option.none<Halt>));
    },
  });
};
