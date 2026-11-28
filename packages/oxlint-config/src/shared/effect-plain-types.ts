import { Array, Match, Option, Record } from 'effect';
import type { TSType } from 'oxc-parser';

import { MAX_ALIAS_DEPTH } from './effect-alias-chain.ts';
import type { Overload } from './effect-overloads.ts';
import { identifierName } from './effect-source-scope.ts';

/**
 * The kinds of type a data-last overload takes first that no data of a helper is: a primitive that holds no data, a
 * literal, or an options object written out. A string, a number, a boolean, a template literal, an array, a tuple or a
 * function type is no such kind, since a `pipe` builds each of them (`HttpClientRequest.bodyText(pipe(parts,
 * Array.join('\n')))`, `pipe(xs, Array.isReadonlyArrayEmpty)`), so a helper that takes one first is told by the reviewed
 * list (`REVIEWED_HELPERS`) instead. An object type literal stays: it is the options bag of `runMain`, `toQueue` and the
 * like, which no code builds with a `pipe`, and without it `NodeRuntime.runMain(pipe(…))` would go unreported.
 */
const PLAIN_TYPES: readonly string[] = ['TSBigIntKeyword', 'TSLiteralType', 'TSNullKeyword', 'TSSymbolKeyword', 'TSTypeLiteral', 'TSUndefinedKeyword'];

/**
 * Whether a type is one of the `PLAIN_TYPES`, or a type parameter constrained to one.
 */
const isPlainType = (type: TSType, constraints: Record.ReadonlyRecord<string, TSType>, depth = 0): boolean => {
  return Match.value(type).pipe(
    Match.when(
      () => {
        return depth > MAX_ALIAS_DEPTH;
      },
      () => {
        return false;
      },
    ),
    Match.discriminator('type')('TSUnionType', ({ types }) => {
      return Array.every(types, (member) => {
        return isPlainType(member, constraints, depth + 1);
      });
    }),
    Match.discriminator('type')('TSTypeReference', ({ typeName }) => {
      return Option.exists(
        Option.flatMap(identifierName(typeName), (name) => {
          return Record.get(constraints, name);
        }),
        (constraint) => {
          return isPlainType(constraint, constraints, depth + 1);
        },
      );
    }),
    Match.orElse(({ type: kind }) => {
      return Array.contains(PLAIN_TYPES, kind);
    }),
  );
};

/**
 * Whether the helper has data-last overloads and each takes a plain value first.
 */
export const hasPlainDataLast = (overloads: readonly Overload[]): boolean => {
  const dataLast = Array.filter(overloads, ({ curried }) => {
    return curried;
  });

  return (
    Array.isReadonlyArrayNonEmpty(dataLast) &&
    Array.every(dataLast, (overload) => {
      return Option.exists(overload.first, (type) => {
        return isPlainType(type, overload.constraints);
      });
    })
  );
};
