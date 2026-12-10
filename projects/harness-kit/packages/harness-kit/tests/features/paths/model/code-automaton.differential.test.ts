import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { startAutomatonScan } from '#src/features/paths/model/code-automaton.ts';
import { codeMentions } from '#src/features/paths/model/code-mentions.ts';
import { type CodeScan, type Span, startScan } from '#src/features/paths/model/code-scan.ts';

/**
 * How many generated pairs of a glob and a code are compared.
 */
const CASES = 3000;

/**
 * The parts a glob is put together from: literals, wildcards, a class, a folder wildcard and slashes.
 */
const GLOB_PARTS: readonly string[] = ['a', 'b', '.', 'env', 'x', '*', '*', '?', '[ab]', '**/', '/', '-'];

/**
 * The characters a code is put together from: those the globs name, a name's neighbours, quotes and a character of two
 * code units.
 */
const CODE_PARTS: readonly string[] = ['a', 'b', '.', 'e', 'n', 'v', 'x', '/', '-', ' ', "'", '_', '😀'];

/**
 * A number scrambled into another, the same each run (a integer hash): the generator of the test has no state, so that
 * a failing case is found again by its index.
 */
const hash = (seed: number) => {
  const first = Math.imul(seed ^ (seed >>> 16), 0x04_5d_9f_3b);
  const second = Math.imul(first ^ (first >>> 16), 0x04_5d_9f_3b);

  return (second ^ (second >>> 16)) >>> 0;
};

/**
 * A text of between one and the most parts, picked from the given ones, for a seed.
 */
const textOf = (parts: readonly string[], seed: number, most: number) => {
  const length = 1 + (hash(seed) % most);

  return Array.join(
    Array.makeBy(length, (place) => {
      return parts[hash(seed * 31 + place + 1) % parts.length] ?? '';
    }),
    '',
  );
};

/**
 * Reads a scan to its end and gives where it found a match.
 */
const finished = (scan: CodeScan): Option.Option<Span> => {
  const progress = scan.step();

  if (progress.done) {
    return progress.found;
  }

  return finished(scan);
};

/**
 * What both readings find for the glob of a generated case in its code: the automaton and the scan of every state.
 */
interface Reading {
  readonly automaton: boolean;
  readonly code: string;
  readonly glob: string;
  readonly states: boolean;
}

/**
 * Both readings of one generated case; none when the glob has no reading.
 */
const readingOf = (index: number): Option.Option<Reading> => {
  const glob = textOf(GLOB_PARTS, index * 7919 + 1, 6);
  const code = textOf(CODE_PARTS, index * 104_729 + 2, 24);

  return Option.map(Array.head(codeMentions([glob])), ({ program }) => {
    return {
      automaton: Option.isSome(finished(startAutomatonScan(program, code))),
      code,
      glob,
      states: Option.isSome(
        finished(
          startScan(program, code, {
            from: 0,
            limit: code.length,
          }),
        ),
      ),
    };
  });
};

describe('the automaton scan of code for a glob', () => {
  const readings = Array.getSomes(Array.makeBy(CASES, readingOf));

  it('has cases that match and cases that do not', () => {
    const matching = Array.filter(readings, ({ states }) => {
      return states;
    });

    assert.isAbove(matching.length, CASES / 20);
    assert.isAbove(readings.length - matching.length, CASES / 20);
  });

  it('finds a match exactly where the scan of every state finds one, for generated globs and code', () => {
    const differing = Array.filter(readings, ({ automaton, states }) => {
      return automaton !== states;
    });

    assert.deepStrictEqual(differing, []);
  });
});
