import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Function, Option, pipe, RegExp, Result, Schema, String } from 'effect';

import { engineLimit } from '#src/features/syntax/model/thrown-error.ts';

/**
 * What the engine throws where a text grows past what a string holds: it refuses the length before it makes one, so
 * nothing is built here.
 */
const tooLongString = Result.try(() => {
  return pipe('x', String.repeat(2 ** 30));
});

/**
 * What the engine throws where a pattern it has to compile is too long, as that of a heredoc's delimiter may be.
 */
const tooLargePattern = Result.try(() => {
  return new RegExp.RegExp(pipe('x', String.repeat(40_000)), 'u').test('x');
});

/**
 * What the engine throws where the call stack ends while it compiles a pattern, in its own words: no `RangeError`.
 */
const overflownPattern = new SyntaxError('Invalid regular expression: /^-[LPe@]+$/u: Stack overflow');

/**
 * An error that is its own cause.
 */
const cyclic: Error = Object.defineProperty(new Error('a defect that names itself'), 'cause', {
  get: () => {
    return cyclic;
  },
});

/**
 * An error that names another as its cause.
 */
const because = (cause: Error) => {
  return new Error('a check stopped', {
    cause,
  });
};

/**
 * The limit a function stopped on, if it stopped on one.
 */
const limitOf = Function.flow(Result.getFailure, Option.flatMap(engineLimit));

/**
 * An answer no call stack holds the way to.
 */
const bottomless = (): boolean => {
  return !bottomless();
};

/**
 * A text whose check overflows the call stack.
 */
const OverflowingText = Schema.String.pipe(Schema.check(Schema.makeFilter(bottomless)));

/**
 * A node with such a text, as the syntax tree's are made.
 */
class OverflowingNode extends Schema.TaggedClass<
  OverflowingNode,
  {
    readonly brand: unique symbol;
  }
>()('OverflowingNode', {
  text: OverflowingText,
}) {}

/**
 * Every way the parser and the walks ask a Schema something without an Effect, each of which runs the check.
 */
const SCHEMA_CALLS: readonly {
  readonly ask: Function.LazyArg<boolean | Option.Option<string> | OverflowingNode>;
  readonly call: string;
}[] = [
  {
    ask: () => {
      return OverflowingNode.make({
        text: 'a',
      });
    },
    call: 'make',
  },
  {
    ask: () => {
      return Schema.is(OverflowingText)('a');
    },
    call: 'Schema.is',
  },
  {
    ask: () => {
      return Schema.decodeOption(OverflowingText)('a');
    },
    call: 'Schema.decodeOption',
  },
];

describe('engineLimit', () => {
  it.each(SCHEMA_CALLS)('finds the end of the call stack behind what a Schema throws for it: $call', ({ ask }) => {
    assert.deepStrictEqual(limitOf(Result.try(ask)), Option.some('RangeError: Maximum call stack size exceeded'));
  });

  it('finds a limit among the reasons of a cause beside a failure', () => {
    const cause = Cause.combine(Cause.fail('an issue'), Cause.die(new RangeError('Maximum call stack size exceeded')));

    assert.deepStrictEqual(
      engineLimit(
        new Error('a check stopped', {
          cause,
        }),
      ),
      Option.some('RangeError: Maximum call stack size exceeded'),
    );
  });

  it('names each limit of the engine a line may exceed: the call stack, a string and a pattern', () => {
    const limits = [limitOf(Result.fail(new RangeError('Maximum call stack size exceeded'))), limitOf(tooLongString), limitOf(tooLargePattern), engineLimit(overflownPattern)];

    assert.deepStrictEqual(limits, [Option.some('RangeError: Maximum call stack size exceeded'), Option.some('RangeError: Invalid string length'), Option.some('SyntaxError: Regular expression too large'), Option.some('SyntaxError: Stack overflow')]);
  });

  it('names the limit, not the error around it, where another names it as its cause', () => {
    assert.deepStrictEqual(engineLimit(because(because(overflownPattern))), Option.some('SyntaxError: Stack overflow'));
  });

  it('gives none for a defect: another error, one a pattern that does not parse throws, or what is no error', () => {
    const unparsable = new SyntaxError('Invalid regular expression: /(/u: Unterminated group');

    assert.deepStrictEqual(Array.map([because(new Error('another')), unparsable, 'RangeError', undefined, 5], engineLimit), Array.replicate(Option.none(), 5));
  });

  it('ends on an error that is its own cause', () => {
    assert.deepStrictEqual(Array.map([cyclic, because(cyclic)], engineLimit), [Option.none(), Option.none()]);
  });
});
