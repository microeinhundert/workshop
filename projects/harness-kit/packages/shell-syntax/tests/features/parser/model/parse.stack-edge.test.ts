import { assert, describe, it, vi } from '@effect/vitest';
import { Array, Effect, Function, Option, Predicate, Result, String } from 'effect';

import type { ParseResult } from '#src/features/syntax/model/parse-result.ts';
import { calledBelow, deepestCall } from '#tests/helpers/stack-edge.ts';

/**
 * A line with every kind of node the parser makes and every pattern it reads by, so that its first parse builds and
 * compiles them all.
 */
const LINE = `A=(a b) B=$C c[1]=2; for x in "$D" \${E:-f} $((1 + g)); do cat <<-F > h 2>&1 | sh; done\n\ti $(j) $'k'\n\tF\ncase l in m) n;; esac; o() { if p; then q <(r); fi; }`;

/**
 * The places for the end of the call stack that are tried, in frames past the start of the parse. With up to about 520
 * the stack has no room to tell of a stop, with about 630 the whole parse fits, and the hundred between are those where
 * it stops on its way; the rest on either side is for an engine that takes more or less for a frame.
 */
const PLACES = Array.range(300, 900);

/**
 * How long the test may run: each place loads the parser anew, about seven milliseconds on a calm machine.
 */
const PATIENCE = 120_000;

/**
 * The parser as a process holds it that has parsed nothing: its patterns not compiled, its Schemas not built.
 */
const freshParser = Effect.promise(() => {
  vi.resetModules();

  return Promise.all([import('#src/features/parser/model/parse.ts'), import('#src/features/syntax/model/thrown-error.ts')]);
});

/**
 * How a parse ended: `read` where it read its text, else the kind of its stop with the problem it names.
 */
const endOf = (result: ParseResult) => {
  if (!Predicate.isTagged(result, 'Partial')) {
    return 'read';
  }

  return Option.match(result.stop, {
    onNone: Function.constant('read'),
    onSome: ({ kind, problem }) => {
      return `${kind}: ${problem}`;
    },
  });
};

/**
 * How the first parse of a process ends where the call stack ends the given number of frames past its start. Where the
 * stack has no room for telling of the stop either, the parse throws, which only a caller at that very place can meet.
 */
const firstParse = Effect.fnUntraced(function* (room: number) {
  const [{ parse }, { engineLimit }] = yield* freshParser;
  const deepest = deepestCall();

  const end = Result.try(() => {
    return calledBelow(deepest - room, () => {
      return endOf(parse(LINE));
    });
  });

  return Result.getOrElse(end, (thrown) => {
    return Option.match(engineLimit(thrown), {
      onNone: () => {
        return `defect thrown: ${globalThis.String(thrown)}`;
      },
      onSome: Function.constant('limit thrown'),
    });
  });
});

describe('parse at the end of the call stack', () => {
  it.effect(
    'takes the end of the stack for a limit wherever it comes in the first parse of a process, and for a defect nowhere',
    () => {
      return Effect.gen(function* () {
        const ends = yield* Effect.forEach(PLACES, firstParse, {
          concurrency: 1,
        });

        assert.deepStrictEqual(Array.dedupe(Array.filter(ends, String.startsWith('defect'))), []);
        // The places tried reach from a stop to a parse that fits.
        assert.isAbove(Array.countBy(ends, String.startsWith('limit: ')), 20);
        assert.deepStrictEqual(Array.last(ends), Option.some('read'));
      });
    },
    PATIENCE,
  );
});
