import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Function, Option, pipe, Schema, String } from 'effect';

import type { FunctionRange } from '#tooling/compile-hints/chunk-syntax.ts';
import { executedFunctions, withCompileHints } from '#tooling/compile-hints/compile-hints.ts';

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
 * Where the function whose text is the given part first begins in the given text and where it ends.
 */
const rangeIn = (text: string, part: string): FunctionRange => {
  const start = offsetOf(text, part);

  return {
    end: start + part.length,
    start,
  };
};

/**
 * Where the function whose text is the given part begins in {@link CHUNK} and where it ends.
 */
const rangeOf = (part: string) => {
  return rangeIn(CHUNK, part);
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
      const hinted = withCompileHints(CHUNK, [rangeOf('()=>1'), rangeOf('function(){return 3}'), rangeOf('async(e)=>e'), rangeOf('()=>8')], 'hoist');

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

    it("hoists an executed declaration of the chunk's top level to the chunk's first statement as the same function in parentheses, so it is defined before any code runs", () => {
      const hinted = withCompileHints(CHUNK, [rangeOf('function f(){return 5}')], 'hoist');

      assert.strictEqual(
        hinted,
        unindent`
          var f=(function f(){return 5});const a=()=>1,b=e=>e+1,c=function(){return 3},d=async(e)=>e;
          ;
          const o={m(){return 6},get g(){return 7},n:()=>8},k=class{h(){return 9}};
          export{a,b,c,d,f,o,k};
        `,
      );
    });

    it('leaves a semicolon where a hoisted declaration was, so the statements around it stay apart', () => {
      const chunk = unindent`
        let x=g
        function f(){return 1}
        (f)()
        export{x};
      `;

      const hinted = withCompileHints(chunk, [rangeIn(chunk, 'function f(){return 1}')], 'hoist');

      assert.strictEqual(
        hinted,
        unindent`
          var f=(function f(){return 1});let x=g
          ;
          (f)()
          export{x};
        `,
      );
    });

    it('wraps the executed functions inside a hoisted declaration with it, and keeps the hashbang first', () => {
      const chunk = unindent`
        #!/usr/bin/env node
        const a=1;async function f(e){return e.map(t=>t+a)}
        export{f};
      `;

      const hinted = withCompileHints(
        chunk,
        [
          {
            end: offsetOf(chunk, '\nexport'),
            start: offsetOf(chunk, 'async'),
          },
          {
            end: offsetOf(chunk, ')}'),
            start: offsetOf(chunk, 't=>'),
          },
        ],
        'hoist',
      );

      assert.strictEqual(
        hinted,
        unindent`
          #!/usr/bin/env node
          var f=(async function f(e){return e.map((t=>t+a))});const a=1;;
          export{f};
        `,
      );
    });

    it('leaves a declaration the chunk assigns to, one below the top level, methods and accessors as they are, since moving or wrapping them would change what they mean', () => {
      const chunk = 'function f(){return 1}function g(){function h(){return 2}return h()}f=g;const o={m(){return 6},get n(){return 7}};export{f,g,o};';

      const hinted = withCompileHints(
        chunk,
        [rangeIn(chunk, 'function f(){return 1}'), rangeIn(chunk, 'function g(){function h(){return 2}return h()}'), rangeIn(chunk, 'function h(){return 2}'), rangeIn(chunk, '(){return 6}'), rangeIn(chunk, '(){return 7}')],
        'hoist',
      );

      assert.strictEqual(hinted, 'var g=(function g(){function h(){return 2}return h()});function f(){return 1};f=g;const o={m(){return 6},get n(){return 7}};export{f,g,o};');
    });

    it("leaves every declaration where it is in a chunk of an import cycle, whose other chunks may call it before the chunk's first statement runs", () => {
      const hinted = withCompileHints(CHUNK, [rangeOf('function f(){return 5}'), rangeOf('()=>1')], 'keep');

      assert.strictEqual(hinted, pipe(CHUNK, String.replace('()=>1', '(()=>1)')));
    });

    it('wraps nested functions that end together, each once', () => {
      const chunk = 'export const curried=e=>t=>e+t;';
      const end = offsetOf(chunk, ';');
      const inner = offsetOf(chunk, 't=>');

      const hinted = withCompileHints(
        chunk,
        [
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
        ],
        'hoist',
      );

      assert.strictEqual(hinted, 'export const curried=(e=>(t=>e+t));');
    });

    it('leaves a chunk with no executed function as it is', () => {
      assert.strictEqual(withCompileHints(CHUNK, [], 'hoist'), CHUNK);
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
