import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { helpersOf } from '#src/shared/effect-signatures.ts';

/**
 * A module that declares a dual with overloads, a dual whose data-last form takes the same arguments, a unary helper,
 * a constructor and a curried helper.
 */
const SOURCE = `
/** Documented \`export const decoy: {}\` text. */
export const getOrElse: {
  <B>(onNone: () => B): <A>(self: Option<A>) => B | A
  <A, B>(self: Option<A>, onNone: () => B): A | B
} = dual(2, () => 1)

export const forEach: {
  <A, B>(f: (a: A) => B, options?: Options): (self: Iterable<A>) => B
  <A, B>(self: Iterable<A>, f: (a: A) => B, options?: Options): B
} = dual((args) => true, () => 1)

export const reduce: {
  <B, A>(b: B, f: (b: B, a: A) => B): (self: Iterable<A>) => B;
  <A, B>(self: Iterable<A>, b: B, f: (b: B, a: A) => B): B;
} = dual(3, () => 1)

export const head = <A>(self: ReadonlyArray<A>): Option<A> => self[0]

export const fromIterable = <A>(collection: Iterable<A>): Array<A> => Array.from(collection)

export const some: <A>(value: A) => Option<A> = option.some

export function trim(self: string): string {
  return self.trim()
}

export const endsWith = (searchString: string) => (self: string): boolean => self.endsWith(searchString)
`;

describe('the helpers of a module source', () => {
  const helpers = helpersOf('Sample', SOURCE);

  it('reads the required arguments of the data-first form of a dual', () => {
    assert.deepStrictEqual(helpers['Sample.getOrElse'], {
      arity: Option.some(2),
      unary: false,
    });
    assert.deepStrictEqual(helpers['Sample.reduce'], {
      arity: Option.some(3),
      unary: false,
    });
  });

  it('leaves out a dual whose data-last form takes as many arguments', () => {
    assert.deepStrictEqual(helpers['Sample.forEach'], {
      arity: Option.none(),
      unary: false,
    });
  });

  it('reads a function that takes its data alone as a unary step', () => {
    assert.deepStrictEqual(helpers['Sample.head'], {
      arity: Option.none(),
      unary: true,
    });
    assert.isTrue(helpers['Sample.fromIterable']?.unary);
    assert.isTrue(helpers['Sample.trim']?.unary);
  });

  it('leaves out a constructor and a curried helper', () => {
    assert.isFalse(helpers['Sample.some']?.unary);
    assert.isFalse(helpers['Sample.endsWith']?.unary);
  });
});
