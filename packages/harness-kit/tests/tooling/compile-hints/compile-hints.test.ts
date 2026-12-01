import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@studio/effect-kit';
import { Effect, Function, Option, pipe, Schema, String } from 'effect';

import { executedFunctions, type FunctionRange, withCompileHints } from '#tooling/compile-hints/compile-hints.ts';

/**
 * The bundle the coverage in these tests was written for.
 */
const BUNDLE = 'file:///work/harness-kit/dist/';

/**
 * A chunk of the bundle, as `vp pack` writes one: function expressions, arrow functions, a declaration and methods.
 */
const CHUNK = unindent`
  const a=()=>1,b=e=>e+1,c=function(){return 3},d=async(e)=>e;
  function f(){return 5}
  const o={m(){return 6},get g(){return 7},n:()=>8},k=class{h(){return 9}};
  export{a,b,c,d,f,o,k};
`;

/**
 * Writes a coverage file's content, as Node writes it.
 */
const encodeCoverage = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Where the given part first starts in the text.
 */
const offsetOf = (text: string, part: string) => {
  return pipe(text, String.indexOf(part), Option.getOrElse(Function.constant(-1)));
};

/**
 * Where the function whose text is the given part begins in {@link CHUNK} and where it ends.
 */
const rangeOf = (text: string) => {
  const start = offsetOf(CHUNK, text);

  return {
    end: start + text.length,
    start,
  };
};

/**
 * The coverage of one function: where it starts and ends and how often it ran.
 */
const functionCoverage = (name: string, range: FunctionRange, count: number) => {
  return {
    functionName: name,
    isBlockCoverage: true,
    ranges: [
      {
        count,
        endOffset: range.end,
        startOffset: range.start,
      },
    ],
  };
};

/**
 * The range from the given start to the given end.
 */
const range = (start: number, end: number): FunctionRange => {
  return {
    end,
    start,
  };
};

describe('compile hints', () => {
  describe('withCompileHints', () => {
    it('wraps the executed function expressions and arrow functions in parentheses, which V8 compiles eagerly', () => {
      const hinted = withCompileHints(CHUNK, [rangeOf('()=>1'), rangeOf('function(){return 3}'), rangeOf('async(e)=>e'), rangeOf('()=>8')]);

      assert.strictEqual(
        hinted,
        unindent`
          const a=(()=>1),b=e=>e+1,c=(function(){return 3}),d=(async(e)=>e);
          function f(){return 5}
          const o={m(){return 6},get g(){return 7},n:(()=>8)},k=class{h(){return 9}};
          export{a,b,c,d,f,o,k};
        `,
      );
    });

    it('leaves declarations, methods and accessors as they are, since parentheses would change what they mean', () => {
      const hinted = withCompileHints(CHUNK, [rangeOf('function f(){return 5}'), rangeOf('(){return 6}'), rangeOf('(){return 7}'), rangeOf('(){return 9}')]);

      assert.strictEqual(hinted, CHUNK);
    });

    it('wraps nested functions that end together, each once', () => {
      const chunk = 'export const curried=e=>t=>e+t;';
      const end = offsetOf(chunk, ';');
      const inner = offsetOf(chunk, 't=>');

      const hinted = withCompileHints(chunk, [
        {
          end,
          start: offsetOf(chunk, 'e=>'),
        },
        {
          end,
          start: inner,
        },
        {
          end,
          start: inner,
        },
      ]);

      assert.strictEqual(hinted, 'export const curried=(e=>(t=>e+t));');
    });

    it('leaves a chunk with no executed function as it is', () => {
      assert.strictEqual(withCompileHints(CHUNK, []), CHUNK);
    });
  });

  describe('executedFunctions', () => {
    it.effect("gives the ranges of the functions that ran, by the bundle's files, from Node's coverage", () => {
      return Effect.gen(function* () {
        const coverage = yield* encodeCoverage({
          result: [
            {
              functions: [functionCoverage('', range(0, 400), 1), functionCoverage('a', range(10, 17), 3), functionCoverage('u', range(26, 33), 0)],
              scriptId: '95',
              url: `${BUNDLE}Latch-CjM_Ktpj.mjs`,
            },
            {
              functions: [functionCoverage('g', range(2, 9), 1)],
              scriptId: '96',
              url: `${BUNDLE}effect/cli.mjs`,
            },
            {
              functions: [functionCoverage('h', range(2, 9), 1)],
              scriptId: '97',
              url: 'file:///work/project/harness.config.ts',
            },
            {
              functions: [],
              scriptId: '98',
              url: 'node:internal/fs/utils',
            },
          ],
        });

        const executed = yield* executedFunctions(BUNDLE, [coverage]);

        assert.deepStrictEqual(executed, {
          'effect/cli.mjs': [
            {
              end: 9,
              start: 2,
            },
          ],
          'Latch-CjM_Ktpj.mjs': [
            {
              end: 400,
              start: 0,
            },
            {
              end: 17,
              start: 10,
            },
          ],
        });
      });
    });

    it.effect('joins the runs of several processes, each function once', () => {
      return Effect.gen(function* () {
        const coverage = yield* encodeCoverage({
          result: [
            {
              functions: [functionCoverage('a', range(10, 17), 1)],
              scriptId: '95',
              url: `${BUNDLE}cli.mjs`,
            },
          ],
        });

        const executed = yield* executedFunctions(BUNDLE, [coverage, coverage]);

        assert.deepStrictEqual(executed, {
          'cli.mjs': [
            {
              end: 17,
              start: 10,
            },
          ],
        });
      });
    });

    it.effect('fails on a coverage file that is not one', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(executedFunctions(BUNDLE, ['{"result": 1}']));

        assert.strictEqual(failure._tag, 'SchemaError');
      });
    });
  });
});
