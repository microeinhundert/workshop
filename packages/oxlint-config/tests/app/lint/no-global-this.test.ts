import { describe } from '@effect/vitest';

import { noGlobalThis } from '#src/app/lint/no-global-this.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a global whose constructor an Effect module of the same name exports.
 */
const constructorError = (name: string) => {
  return {
    data: {
      name,
    },
    messageId: 'effectConstructor',
  };
};

/**
 * The diagnostic of any other global read through `globalThis`.
 */
const globalError = (name: string) => {
  return {
    data: {
      name,
    },
    messageId: 'namedGlobal',
  };
};

/**
 * The diagnostic of the global object read as a whole, so that no one global is named.
 */
const WHOLE_ERROR = {
  messageId: 'globalObject',
};

describe('house/no-global-this', () => {
  describe('names the replacement of a global read through globalThis', () => {
    ruleTester.run('house/no-global-this', noGlobalThis, {
      invalid: [
        {
          code: "import { String } from 'effect'; const text = globalThis.String(cause);",
          errors: [
            {
              message:
                "Effect's `String` module exports the global constructor: write `String.String`, also for its statics, where the module imports `String` of `effect`, and `String` alone where it does not. As a type, `String` alone names the global beside that import too.",
            },
          ],
          name: 'a call of a constructor',
        },
        {
          code: "import { Array, String } from 'effect'; const lines = Array.map(printed, globalThis.String);",
          errors: [constructorError('String')],
          name: 'a constructor handed on as a callback',
        },
        {
          code: "import { Number } from 'effect'; const red = globalThis.Number.parseInt(digits, 16);",
          errors: [constructorError('Number')],
          name: 'a static of a constructor, reported once',
        },
        {
          code: "import { String } from 'effect'; const tab = globalThis.String.raw`\\t`;",
          errors: [constructorError('String')],
          name: 'the tag of a template',
        },
        {
          code: "import { RegExp } from 'effect'; const word = (): globalThis.RegExp => { return PATTERN; };",
          errors: [constructorError('RegExp')],
          name: 'the type of a constructor',
        },
        {
          code: 'const seconds = globalThis.Math.ceil(elapsed);',
          errors: [
            {
              message: 'Write `Math` without `globalThis`, or what `effect` has in its place.',
            },
          ],
          name: 'a global no module of Effect shadows',
        },
        {
          code: 'type Fetcher = typeof globalThis.fetch;',
          errors: [globalError('fetch')],
          name: 'a type query',
        },
        {
          code: 'class Refusing extends globalThis.WebSocket {}',
          errors: [globalError('WebSocket')],
          name: 'a base class',
        },
        {
          code: 'const folder = globalThis.process.cwd();',
          errors: [globalError('process')],
          name: 'the process',
        },
      ],
      valid: [
        "import { String } from 'effect'; const text = String.String(cause);",
        "import { Number } from 'effect'; const red = Number.Number.parseInt(digits, 16);",
        'const text = String(cause);',
        'const seconds = Math.ceil(elapsed);',
        {
          code: 'const read = (globalThis: Host) => { return globalThis.String; };',
          name: 'a binding of the module',
        },
        {
          code: 'const text = host.globalThis.String; const host = { globalThis: 1 };',
          name: 'a member and a key of that name',
        },
      ],
    });
  });

  describe('reports the spellings that hide the global', () => {
    ruleTester.run('house/no-global-this', noGlobalThis, {
      invalid: [
        {
          code: "const text = globalThis['String'](cause);",
          errors: [constructorError('String')],
          name: 'a quoted member',
        },
        {
          code: 'const text = (globalThis as Host).String(cause);',
          errors: [constructorError('String')],
          name: 'a member behind an assertion',
        },
        {
          code: 'const text = globalThis?.String(cause);',
          errors: [constructorError('String')],
          name: 'an optional member',
        },
        {
          code: 'const found = globalThis[name];',
          errors: [
            {
              message: 'Name the one global the code reads instead of taking the whole global object (`globalThis`), which hides from a reader and from the lint which global that is.',
            },
          ],
          name: 'a member named at run time',
        },
        {
          code: 'const { crypto } = globalThis;',
          errors: [WHOLE_ERROR],
          name: 'a destructuring',
        },
        {
          code: 'const host = globalThis;',
          errors: [WHOLE_ERROR],
          name: 'an alias',
        },
        {
          code: 'type Host = typeof globalThis;',
          errors: [WHOLE_ERROR],
          name: 'the type of the global object',
        },
      ],
      valid: [],
    });
  });

  describe('names the global in the text of a program', () => {
    ruleTester.run('house/no-global-this', noGlobalThis, {
      invalid: [
        {
          code: "const PROGRAM = 'globalThis.process.exitCode = 2;';",
          errors: [globalError('process')],
          name: 'a string',
        },
        {
          code: 'const program = unindent`globalThis.process.nextTick(() => { throw ${thrown}; }); globalThis.fetch(${url});`;',
          errors: [globalError('process'), globalError('fetch')],
          name: 'a template, with each of its parts',
        },
        {
          code: "const program = 'globalThis.process.kill(globalThis.process.pid)';",
          errors: [globalError('process')],
          name: 'a global a text reads twice, reported once',
        },
        {
          code: "const program = 'if (globalThis.origin === own) {}';",
          errors: [globalError('origin')],
          name: 'a global a text compares',
        },
      ],
      valid: [
        "const program = 'process.exitCode = 2;';",
        {
          code: "const preload = 'globalThis.preloaded = true;';",
          name: 'a global a text makes, which has no other name to be written by',
        },
        {
          code: "const text = 'the global object (globalThis) of host.globalThis.process';",
          name: 'the object as a word, and a member of that name',
        },
      ],
    });
  });
});
