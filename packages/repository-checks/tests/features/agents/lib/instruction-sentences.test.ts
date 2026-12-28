import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { instructionSentences, isAddingToRoot } from '#src/features/agents/lib/instruction-sentences.ts';

describe('Instruction sentences', () => {
  it('splits the prose after the frontmatter into sentences and clauses, without the markup', () => {
    const sentences = instructionSentences(unindent`
      ---
      name: kit
      ---

      ## Before a commit

      - **Run** the \`check\`: read [its verdict](docs/checks.md). Then commit; push after.

      ~~~sh
      npm run check. And more.
      ~~~

      1. End.
    `);

    assert.deepStrictEqual(sentences, [
      {
        line: 5,
        text: 'Before a commit',
      },
      {
        line: 7,
        text: 'Run the check:',
      },
      {
        line: 7,
        text: 'read its verdict.',
      },
      {
        line: 7,
        text: 'Then commit;',
      },
      {
        line: 7,
        text: 'push after.',
      },
      {
        line: 13,
        text: 'End.',
      },
    ]);
  });

  it('reads a document whole that opens with dashes and closes them nowhere', () => {
    assert.deepStrictEqual(instructionSentences('---\nRead this.'), [
      {
        line: 1,
        text: '---',
      },
      {
        line: 2,
        text: 'Read this.',
      },
    ]);
  });

  it.each([
    {
      expected: true,
      sentence: 'These instructions add to the root AGENTS.md.',
    },
    {
      expected: true,
      sentence: 'Adds to the root AGENTS.md.',
    },
    {
      expected: false,
      sentence: 'Add the package to the root manifest.',
    },
  ])('answers $expected for "$sentence" adding to the root', ({ expected, sentence }) => {
    assert.strictEqual(isAddingToRoot(sentence), expected);
  });
});
