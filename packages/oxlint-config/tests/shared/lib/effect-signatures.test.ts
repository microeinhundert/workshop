import { assert, describe, it } from '@effect/vitest';
import { Option, Predicate, Record } from 'effect';

import { type Classification, helpersOf } from '#src/shared/lib/effect-signatures.ts';
import type { ModuleFile } from '#src/shared/lib/effect-source-scope.ts';

/**
 * The internal module the sample module aliases, with the dual predicates the helpers of Effect decide by.
 */
const INTERNAL = `
  export const forEach = dual((args) => typeof args[1] === "function", (self, f) => 1)

  export const zip = dual((args) => isEffect(args[1]), (self, that) => 1)

  export const catchTag = dual((args) => isEffect(args[0]), (self, k, f) => 1)

  export const mapStream = dual((args) => isStream(args[0]), (self, f) => 1)

  export const merge = dual((args) => isStream(args[0]), (self, that) => 1)

  export const bodyText = dual((args) => isRequest(args[0]), (self, body) => 1)

  export const options = dual((args) => isEffect(args[0]), (self, options) => 1)

  export const makeRunMain = (f): { (): void } => dual((args) => isEffect(args[0]), (effect, options) => 1)

  export const both = dual((args) => isEffect(args[0]) && isEffect(args[1]), (self, that) => 1)

  export const fromOption = dual((args) => args.length >= 2 || isOption(args[0]), (self, onNone) => 1)
`;

/**
 * A module that declares duals in the several ways Effect does: an object type of overloads, a trailing line comment, an
 * alias of an internal module, an aliased export, a function with overload signatures, an arrow function and a constructor.
 */
const SOURCE = `
  import * as internal from "./internal/effect.ts"

  export const getOrElse: {
    <B>(onNone: () => B): <A>(self: Option<A>) => B | A
    <A, B>(self: Option<A>, onNone: () => B): A | B
  } = dual(2, () => 1)

  export const liftPredicate: { // Note: the refinement overloads come first
    <A, B extends A>(refinement: Refinement<A, B>): (a: A) => Option<B>
    <A, B extends A>(self: A, refinement: Refinement<A, B>): Option<B>
  } = dual(2, () => 1)

  export const replicate: {
    (n: number): <A>(a: A) => Array<A>
    <A>(a: A, n: number): Array<A>
  } = dual(2, () => 1)

  export const reduce: {
    <B, A>(b: B, f: (b: B, a: A) => B): (self: Iterable<A>) => B;
    <A, B>(self: Iterable<A>, b: B, f: (b: B, a: A) => B): B;
  } = dual(3, () => 1)

  const catch_: {
    <E, B>(f: (e: E) => B): <A>(self: Effect<A, E>) => Effect<A | B>
    <A, E, B>(self: Effect<A, E>, f: (e: E) => B): Effect<A | B>
  } = internal.catch_

  export { catch_ as catch }

  export const forEach: {
    <A, B>(f: (a: A) => B, options?: Options): (self: Iterable<A>) => B
    <A, B>(self: Iterable<A>, f: (a: A) => B, options?: Options): B
  } = internal.forEach

  export const zip: {
    <B>(that: Effect<B>, options?: Options): <A>(self: Effect<A>) => Effect<[A, B]>
    <A, B>(self: Effect<A>, that: Effect<B>, options?: Options): Effect<[A, B]>
  } = internal.zip

  export const catchTag: {
    <const K extends Tags<E>, E, A1>(k: K, f: (e: E) => A1): <A>(self: Effect<A, E>) => Effect<A | A1>
    <A, E, const K extends Tags<E>, A1>(self: Effect<A, E>, k: K, f: (e: E) => A1): Effect<A | A1>
  } = internal.catchTag

  export const mapStream: {
    <A, B>(f: (a: A) => B): (self: Stream<A>) => Stream<B>
    <A, B>(self: Stream<A>, f: (a: A) => B): Stream<B>
  } = internal.mapStream

  export const merge: {
    <B>(that: Stream<B>): <A>(self: Stream<A>) => Stream<A | B>
    <A, B>(self: Stream<A>, that: Stream<B>): Stream<A | B>
  } = internal.merge

  export const fromOption: <
    Arg extends Option<unknown> | LazyArg<unknown>,
    Rest extends [] | [onNone: LazyArg<unknown> | undefined] = []
  >(
    arg: Arg & (Rest extends [] ? unknown : Option<unknown>),
    ...rest: Rest
  ) => [Arg] extends [Option<infer A>] ? Effect<A> : never = internal.fromOption

  export const forkChild: <Arg extends Effect<any> | { readonly startImmediately?: boolean } | undefined = {}>(
    effectOrOptions?: Arg,
    options?: { readonly startImmediately?: boolean } | undefined
  ) => [Arg] extends [Effect<infer A>] ? Effect<Fiber<A>> : <A>(self: Effect<A>) => Effect<Fiber<A>> = internal.forkChild

  export const bodyText: {
    (body: string): (self: Request) => Request
    (self: Request, body: string): Request
  } = internal.bodyText

  export const join: {
    (separator: string): (self: Parts) => string
    (self: Parts, separator: string): string
  } = internal.bodyText

  export const times: {
    (count: number): (self: Effect) => Effect
    (self: Effect, count: number): Effect
  } = internal.options

  export const withOptions: {
    (options: { readonly depth?: number }): (self: Effect) => Effect
    (self: Effect, options?: { readonly depth?: number }): Effect
  } = internal.options

  export const runMain: {
    (options?: { readonly teardown?: Teardown }): <A>(effect: Effect<A>) => void
    <A>(effect: Effect<A>, options?: { readonly teardown?: Teardown }): void
  } = internal.makeRunMain(() => undefined)

  export const both: {
    (options: { readonly depth?: number }): <A>(self: Effect<A>) => Effect<A>
    <A>(self: Effect<A>, that: Effect<A>): Effect<A>
  } = internal.both

  export const catchTags: {
    <Cases>(cases: Cases): <A>(self: Effect<A>) => Effect<A>
    <A, Cases>(self: Effect<A>, cases: Cases): Effect<A>
  } = internal.options

  export const withSpan: {
    (name: string): <A>(self: Layer<A>) => Layer<A>
    <A>(self: Layer<A>, name: string): Layer<A>
  } = function () {
    return undefined
  }

  export const head = <A>(self: ReadonlyArray<A>): Option<A> => self[0]

  export const fromIterable = <A>(collection: Iterable<A>): Array<A> => Array.from(collection)

  export const some: <A>(value: A) => Option<A> = option.some

  export function trim(self: string): string
  export function trim(self: string, ...rest: Array<string>): string
  export function trim(self: string): string {
    return self.trim()
  }

  export function build(self: Layer): Effect {
    return self
  }

  export const endsWith = (searchString: string) => (self: string): boolean => self.endsWith(searchString)
`;

/**
 * The text of the files a module imports.
 */
const FILES = {
  './internal/effect.ts': {
    path: '/effect/internal/effect.ts',
    text: INTERNAL,
  },
} satisfies {
  readonly [key: string]: ModuleFile;
};

/**
 * The helpers of the sample source as the module of that name.
 */
const helpersOfModule = (
  module: string,
): {
  readonly [key: string]: Classification;
} => {
  return helpersOf(
    module,
    {
      path: `/effect/${module}.ts`,
      text: SOURCE,
    },
    (specifier) => {
      return Record.get<string, ModuleFile>(FILES, specifier);
    },
  );
};

describe('the helpers of a module source', () => {
  const helpers = helpersOfModule('Sample');

  /**
   * The fewest arguments that make a call of a helper of the sample data-first.
   */
  const threshold = (name: string): Option.Option<number> => {
    return helpers[name]?.threshold ?? Option.none();
  };

  it('reads the arguments of the data-first form of a dual, whatever its first parameter is called', () => {
    assert.deepStrictEqual(threshold('getOrElse'), Option.some(2));
    assert.deepStrictEqual(threshold('replicate'), Option.some(2));
    assert.deepStrictEqual(threshold('reduce'), Option.some(3));
  });

  it('reads an overload after a trailing line comment', () => {
    assert.deepStrictEqual(threshold('liftPredicate'), Option.some(2));
  });

  it('reads a helper exported under another name and an alias of an internal module', () => {
    assert.deepStrictEqual(threshold('catch'), Option.some(2));
    assert.isFalse(Predicate.hasProperty(helpers, 'catch_'));
    assert.deepStrictEqual(threshold('forEach'), Option.some(3));
  });

  it('counts the widest data-last form of a dual whose optional arguments make the forms overlap', () => {
    assert.deepStrictEqual(threshold('zip'), Option.some(3));
  });

  it('reads the argument a dual tells a function by', () => {
    assert.deepStrictEqual(helpers.forEach?.functionAt, Option.some(1));
    assert.deepStrictEqual(helpers.zip?.functionAt, Option.none());
  });

  it('reads a first argument that is the data when the data-last form takes an options object there', () => {
    assert.isTrue(helpers.withOptions?.firstArgument);
  });

  it('follows a helper built by a function that returns a dual, as runMain is by makeRunMain', () => {
    assert.isTrue(helpers.runMain?.firstArgument);
    assert.isTrue(helpers.runMain?.unary);
  });

  it('leaves a first argument that a pipe can build to the reviewed list: a string, a number or a function', () => {
    assert.isFalse(helpers.bodyText?.firstArgument);
    assert.isFalse(helpers.join?.firstArgument);
    assert.isFalse(helpers.times?.firstArgument);
    assert.isFalse(helpers.mapStream?.firstArgument);
  });

  it('proves nothing from the operands of a conjunction in a dual predicate', () => {
    assert.isFalse(helpers.both?.firstArgument);
  });

  it('takes the helpers of Effect that were reviewed by hand as they are', () => {
    const effect = helpersOfModule('Effect');

    assert.isTrue(effect.forkChild?.firstArgument);
    assert.isFalse(effect.fromOption?.firstArgument);
    assert.isFalse(effect.catchTag?.firstArgument);
    assert.deepStrictEqual(effect.catchTag?.stringAt, Option.some(1));
    assert.isTrue(effect.fromOption?.unary);
    assert.isTrue(effect.forkChild?.unary);
    assert.isFalse(effect.catchTag?.unary);
  });

  it('takes catchTags, whose count misses its 2-argument call, by its first argument', () => {
    assert.isTrue(helpersOfModule('Effect').catchTags?.firstArgument);
  });

  it('proves the span helpers and replicateEffect by the string or number after their first argument, not by the first', () => {
    const effect = helpersOfModule('Effect');

    assert.isFalse(effect.withSpan?.firstArgument);
    assert.deepStrictEqual(effect.withSpan?.stringAt, Option.some(1));
    assert.deepStrictEqual(helpersOfModule('Layer').withSpan?.stringAt, Option.some(1));
    assert.deepStrictEqual(helpers.withSpan?.stringAt, Option.none());
  });

  it('leaves a first argument that a data-last form fills with data to the count', () => {
    assert.isFalse(helpers.merge?.firstArgument);
    assert.isFalse(helpers.zip?.firstArgument);
    assert.isFalse(helpers.catchTag?.firstArgument);
    assert.isFalse(helpers.fromOption?.firstArgument);
  });

  it('reads a function that takes its data alone as a unary step', () => {
    assert.isTrue(helpers.head?.unary);
    assert.isTrue(helpers.fromIterable?.unary);
    assert.isTrue(helpers.build?.unary);
  });

  it('leaves out a constructor, a curried helper and a function of several overloads', () => {
    assert.isFalse(helpers.some?.unary);
    assert.isFalse(helpers.endsWith?.unary);
    assert.isFalse(helpers.trim?.unary);
    assert.isFalse(helpers.getOrElse?.unary);
  });

  it('reads the arguments of fromOption from its predicate', () => {
    assert.deepStrictEqual(threshold('fromOption'), Option.some(2));
  });
});
