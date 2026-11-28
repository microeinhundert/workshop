import { Array, Match, Option, Record } from 'effect';
import type { TSType } from 'oxc-parser';

import { MAX_ALIAS_DEPTH } from './effect-alias-chain.ts';
import type { Overload } from './effect-overloads.ts';
import { identifierName } from './effect-source-scope.ts';

/**
 * The kinds of type a `pipe` never builds.
 */
const PLAIN_TYPES: readonly string[] = [
  'TSArrayType',
  'TSBigIntKeyword',
  'TSBooleanKeyword',
  'TSFunctionType',
  'TSLiteralType',
  'TSNullKeyword',
  'TSNumberKeyword',
  'TSStringKeyword',
  'TSSymbolKeyword',
  'TSTemplateLiteralType',
  'TSTupleType',
  'TSTypeLiteral',
  'TSTypeOperator',
  'TSUndefinedKeyword',
];

/**
 * Whether a type is one a `pipe` never builds: a primitive, a literal, a function, an options object, an array or tuple,
 * or a type parameter constrained to one.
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
