import { assert, describe, it } from '@effect/vitest';
import { thrownText } from '@microeinhundert/effect-kit';
import { Array, Cause, Effect, Function, MutableList, MutableRef, Option, pipe, RegExp, Result, Schema, SchemaParser, String, Struct } from 'effect';

import { engineLimit, thrownProblem } from '#src/features/syntax/model/thrown-error.ts';
import { calledToTheEnd } from '#tests/helpers/stack-edge.ts';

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
 * What the engine throws where the call stack ends while it compiles a pattern, which it does as the pattern is first
 * asked: each call on the way to the end of the stack asks another pattern, and those of the last hundreds fail.
 */
const overflownPatterns = () => {
  const thrown = MutableList.make<unknown>();
  const asked = MutableRef.make(0);

  const end = Result.try(() => {
    return calledToTheEnd(() => {
      const answer = Result.try(() => {
        return new RegExp.RegExp(`^(?:-S${MutableRef.incrementAndGet(asked)}|--split-string=)([\\s\\S]+)$`, 'u').test('a');
      });

      if (Result.isFailure(answer)) {
        MutableList.append(thrown, answer.failure);
      }
    });
  });

  assert.deepStrictEqual(Option.flatMap(Result.getFailure(end), engineLimit), Option.some('RangeError: Maximum call stack size exceeded'));

  return MutableList.toArray(thrown);
};

/**
 * The same end of the stack in other words, which Node 26 writes for a few in a hundred patterns that stand in the code
 * and are first asked close to it; no test here makes the engine write them.
 */
const overflownLiteral = new SyntaxError('Invalid regular expression: /^-[LPe@]+: $/u: Maximum call stack size exceeded');

/**
 * An error that is its own cause, as itself or in what the function makes of it, and tells one that asks for it without
 * end.
 */
const cyclic = (held: (error: Error) => Cause.Cause<never> | Error = Function.identity) => {
  const asked = MutableRef.make(0);

  const error: Error = Object.defineProperty(new Error('a defect that names itself'), 'cause', {
    get: () => {
      assert.isBelow(MutableRef.incrementAndGet(asked), 1000, 'the causes of an error are looked through without end');

      return held(error);
    },
  });

  return error;
};

/**
 * An error that names another as its cause.
 */
const because = (cause: unknown) => {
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
const isBottomless = (): boolean => {
  return !isBottomless();
};

/**
 * A text whose check overflows the call stack.
 */
const OverflowingText = Schema.String.pipe(Schema.check(Schema.makeFilter(isBottomless)));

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

describe('A thrown error', () => {
  it('is told by what stands at its bottom, with the error it was thrown as', () => {
    const defect = new TypeError('left is not a function');

    const inSchema = Array.map([defect, 'no left side'], (thrown) => {
      return Result.try(() => {
        return Schema.is(
          Schema.String.pipe(
            Schema.check(
              Schema.makeFilter(() => {
                return Effect.runSync(Effect.die(thrown));
              }),
            ),
          ),
        )('a');
      });
    });

    assert.deepStrictEqual(Array.map(inSchema, Result.mapError(thrownProblem)), [
      Result.fail('TypeError: left is not a function (thrown as Error: Type guard adapter can only return false for schema issues)'),
      Result.fail('"no left side" (thrown as Error: Type guard adapter can only return false for schema issues)'),
    ]);
    assert.deepStrictEqual(Array.map([defect, because(because(defect)), cyclic(), 'a text', undefined, Cause.empty], thrownProblem), [
      'TypeError: left is not a function',
      'TypeError: left is not a function (thrown as Error: a check stopped)',
      'Error: a defect that names itself',
      '"a text"',
      'undefined',
      'a value that says nothing',
    ]);
  });

  it('is told by every defect of a cause, each once', () => {
    const defect = new TypeError('left is not a function');
    const causes = [Cause.combine(Cause.die(defect), Cause.die('no left side')), Cause.combine(Cause.die(because(defect)), Cause.die(new TypeError(defect.message))), Cause.combine(Cause.die(cyclic()), Cause.die(defect))];

    assert.deepStrictEqual(Array.map(causes, Function.flow(because, thrownProblem)), [
      'TypeError: left is not a function; "no left side" (thrown as Error: a check stopped)',
      'TypeError: left is not a function (thrown as Error: a check stopped)',
      'Error: a defect that names itself; TypeError: left is not a function (thrown as Error: a check stopped)',
    ]);
  });

  it('cuts a long value that is no error', () => {
    assert.match(thrownProblem(because(Cause.die(pipe('x', String.repeat(1000))))), /^"x{299}… \(thrown as Error: a check stopped\)$/u);
  });

  it("tells a Schema's issue by what was expected and where, not by the Schema's tree, and cuts a long one", () => {
    const invalid = Result.try(() => {
      return Schema.NonEmptyString.make('');
    });

    const manyPlaces = SchemaParser.decodeUnknownResult(Schema.Array(Schema.Finite))(Array.replicate('1', 100), {
      errors: 'all',
    });

    const long = Option.map(Result.getFailure(manyPlaces), Function.flow(because, thrownProblem));

    assert.deepStrictEqual(Result.mapError(invalid, thrownProblem), Result.fail('Expected a value with a length of at least 1 (thrown as Error: Schema validation failed)'));
    assert.match(Option.getOrThrow(long), /^Expected number at \[0\] .{250,300}… \(thrown as Error: a check stopped\)$/u);
  });

  it.each(SCHEMA_CALLS)('finds the end of the call stack behind what a Schema throws for it: $call', ({ ask }) => {
    assert.deepStrictEqual(limitOf(Result.try(ask)), Option.some('RangeError: Maximum call stack size exceeded'));
  });

  it.effect('finds a limit behind any reason of a cause, a failure Effect makes a defect of before it', () => {
    return Effect.gen(function* () {
      const overflow = Effect.sync(isBottomless);

      const causes = yield* Effect.forEach(
        [Effect.fail('an issue').pipe(Effect.ensuring(overflow)), Effect.die(cyclic()).pipe(Effect.ensuring(overflow)), overflow],
        (effect) => {
          return effect.pipe(Effect.sandbox, Effect.flip);
        },
        {
          concurrency: 1,
        },
      );

      const reasons = Array.map(causes, (cause) => {
        return Array.map(cause.reasons, Struct.get('_tag'));
      });

      assert.deepStrictEqual(reasons, [['Die', 'Die'], ['Die', 'Die'], ['Die']]);
      assert.deepStrictEqual(Array.map(Array.map(causes, because), engineLimit), Array.replicate(Option.some('RangeError: Maximum call stack size exceeded'), 3));
    });
  });

  it('names each limit of the engine a line may exceed: the call stack, a string and a pattern', () => {
    const limits = [limitOf(Result.try(isBottomless)), limitOf(tooLongString), limitOf(tooLargePattern), engineLimit(overflownLiteral)];

    assert.deepStrictEqual(limits, [
      Option.some('RangeError: Maximum call stack size exceeded'),
      Option.some('RangeError: Invalid string length'),
      Option.some('SyntaxError: Regular expression too large'),
      Option.some('SyntaxError: Maximum call stack size exceeded'),
    ]);
  });

  it('takes whatever the engine throws for a pattern where the call stack ends for a limit', () => {
    const thrown = overflownPatterns();

    assert.isAbove(thrown.length, 20);
    assert.include(Array.join(Array.map(thrown, thrownText), '\n'), ': Stack overflow');
    assert.strictEqual(Array.getSomes(Array.map(thrown, engineLimit)).length, thrown.length);
  });

  it('names the limit, not the error around it, where another names it as its cause', () => {
    assert.deepStrictEqual(engineLimit(because(because(overflownLiteral))), Option.some('SyntaxError: Maximum call stack size exceeded'));
  });

  it('gives none for a defect: another error, a syntax error of no pattern, or what is no error', () => {
    const flags = new SyntaxError("Invalid flags supplied to RegExp constructor 'q'");

    assert.deepStrictEqual(Array.map([because(new Error('another')), flags, 'RangeError', undefined, 5], engineLimit), Array.replicate(Option.none(), 5));
  });

  it('tells a value that refuses to be looked at, alone or behind an error, instead of throwing in its turn', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});

    revoke();

    const secretive = Object.defineProperty(new Error('a defect that keeps its cause'), 'cause', {
      get: () => {
        return Option.getOrThrow(Option.none<string>());
      },
    });

    const thrown = [proxy, because(proxy), secretive];

    assert.deepStrictEqual(Array.map(thrown, engineLimit), Array.replicate(Option.none(), 3));
    assert.deepStrictEqual(Array.map(thrown, thrownProblem), ['[inspection threw]', '[inspection threw] (thrown as Error: a check stopped)', 'Error: a defect that keeps its cause']);
  });

  it('finds a limit beside a value that refuses to be looked at', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});

    revoke();

    const both = Cause.fromReasons(Array.map([proxy, overflownLiteral], Cause.makeDieReason));

    assert.deepStrictEqual(engineLimit(because(both)), Option.some('SyntaxError: Maximum call stack size exceeded'));
  });

  it('finds a limit four calls of a Schema below a defect that is its own cause', () => {
    const inCall = Function.flow(Cause.die, because);
    const below = pipe(new RangeError('Maximum call stack size exceeded'), inCall, inCall, inCall, inCall);

    assert.deepStrictEqual(engineLimit(because(Cause.combine(Cause.die(cyclic()), Cause.die(below)))), Option.some('RangeError: Maximum call stack size exceeded'));
  });

  it('ends on an error that is its own cause, on one that stands twice behind itself and on causes without end', () => {
    const twice = cyclic((error) => {
      return Cause.combine(Cause.die(error), Cause.die(because(error)));
    });

    const endless = cyclic((error) => {
      return Object.defineProperty(new Error('a defect with another behind it'), 'cause', {
        get: () => {
          return error.cause;
        },
      });
    });

    assert.deepStrictEqual(Array.map([cyclic(), because(cyclic()), twice, endless], engineLimit), Array.replicate(Option.none(), 4));
  });
});
