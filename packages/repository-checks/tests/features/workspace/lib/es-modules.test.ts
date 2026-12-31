import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { commonJsLines, isCommonJsModule } from '#src/features/workspace/lib/es-modules.ts';

/**
 * Where `commonJsLines` finds each construct of a file, without its fix, which the Check's suite asserts.
 */
const located = (path: string, text: string) => {
  return Array.map(commonJsLines(path, text), ({ construct, line }) => {
    return {
      construct,
      line,
    };
  });
};

describe('ES modules', () => {
  it('finds every CommonJS construct on the lines of a script, a workflow, a manifest or a JavaScript bin', () => {
    const script = 'set -eu\nnode -p "require.resolve(\'effect/package.json\')"\nnode --input-type=module -e "console.log(1)"\n';
    const bin = "import { existsSync } from 'node:fs';\nmodule.exports = existsSync;\nconst probe = __require('x');\n";

    assert.deepStrictEqual(
      [located('scripts/run.sh', script), located('packages/kit/bin/kit.mjs', bin), located('.github/workflows/ci.yml', 'run: node --print 1')],
      [
        [
          {
            construct: 'node -p',
            line: 2,
          },
          {
            construct: 'require(…)',
            line: 2,
          },
        ],
        [
          {
            construct: 'module.exports',
            line: 2,
          },
        ],
        [
          {
            construct: 'node -p',
            line: 1,
          },
        ],
      ],
    );
  });

  it('reads every construct in a code block of a document, and in its inline code only a call or command with an argument', () => {
    const document = unindent`
      Never \`.cjs\`, \`module.exports\`, \`require(…)\` or \`node -p\` \`.cjs\`.
      Run \`node -p 1\` nowhere.

      ~~~sh
      node tool.cjs
      ~~~

      Prose says require( freely, but not \`require.resolve('x')\`.
    `;

    assert.deepStrictEqual(located('docs/notes.md', document), [
      {
        construct: 'node -p',
        line: 2,
      },
      {
        construct: '.cjs',
        line: 5,
      },
      {
        construct: 'require(…)',
        line: 8,
      },
    ]);
  });

  it('leaves TypeScript to lint and other files alone', () => {
    assert.deepStrictEqual([commonJsLines('packages/kit/src/kit.ts', 'const a = require("x");'), commonJsLines('notes.txt', 'require("x")')], [[], []]);
  });

  it('tells a CommonJS module by its extension', () => {
    assert.deepStrictEqual([isCommonJsModule('tooling/probe.cjs'), isCommonJsModule('tooling/probe.mjs')], [true, false]);
  });
});
