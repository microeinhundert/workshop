import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { isDeepDive, MAIN_PATH_LIMITS, MAX_SOURCE_PATHS, readabilityProblems } from '#src/shared/model/readability.ts';

/**
 * A paragraph of the given number of words.
 */
const words = (count: number) => {
  return Array.join(Array.replicate('word', count), ' ');
};

/**
 * A sentence naming the given number of source paths.
 */
const paths = (count: number) => {
  return Array.join(Array.replicate('`src/a.ts`', count), ', ');
};

describe('the shape of a page', () => {
  it('finds a paragraph longer than three sentences, a link counted by its text', () => {
    const page = `${words(MAIN_PATH_LIMITS.paragraphWords - 1)} [two words](/docs/a/very/long/link)\n\n${words(MAIN_PATH_LIMITS.paragraphWords)}`;

    assert.deepStrictEqual(readabilityProblems(page, false), [`a paragraph of 61 words (at most 60): "word word word word word word word word…"`]);
  });

  it('finds a run of four paragraphs that nothing breaks up, headings not counting as a break', () => {
    const page = unindent`
      One.

      Two.

      ## A heading

      Three.

      Four.
    `;

    assert.deepStrictEqual(readabilityProblems(page, false), ['4 paragraphs of prose in a row (at most 3), up to "Four.…"']);
  });

  it('lets code, a list, a table or a component break a run up', () => {
    const page = unindent`
      One.

      Two.

      Three.

      ~~~sh
      npm ci

      npm test
      ~~~

      One.

      - a list

      Two.

      | a | table |

      Three.

      <Callout>Four.</Callout>

      One.
    `;

    assert.deepStrictEqual(readabilityProblems(page, false), []);
  });

  it('leaves the content of an accordion alone', () => {
    const accordion = `<Accordion title="Details">\n\n${words(100)}\n\n~~~sh\nnpm ci\n\n~~~\n\n${words(10)}\n\n${words(10)}\n\n${words(10)}\n\n</Accordion>\n\nAfter.`;

    assert.deepStrictEqual(readabilityProblems(accordion, false), []);
  });

  it('tells a deep dive by its front matter alone', () => {
    const marked = '---\ntitle: X\ndeepDive: true\n---\n\nText.';
    const described = '---\ntitle: X\ndescription: deepDive: true is not on a line of its own\n---\n\nText.';

    assert.deepStrictEqual([isDeepDive(marked), isDeepDive(described)], [true, false]);
  });

  it('lets a deep dive run long, but wants a summary before its first section and no paragraph over 120 words', () => {
    const readable = `# Gates\n\n**In short:** a gate runs one check.\n\n${words(120)}\n\n${words(120)}\n\n${words(120)}\n\n${words(120)}\n\n## More`;
    const dense = `# Gates\n\n${words(121)}\n\n## In short\n\n**In short:** too late.`;

    assert.deepStrictEqual(readabilityProblems(readable, true), []);
    assert.deepStrictEqual(readabilityProblems(dense, true), ['no "**In short:**" summary before its first section', 'a paragraph of 121 words (at most 120): "word word word word word word word word…"']);
  });

  it('wants the source paths of a deep dive gathered under "Where it lives", a table and a few in its sentences aside', () => {
    const gathered = `# A\n\n**In short:** x.\n\n${paths(MAX_SOURCE_PATHS)}\n\n| File |\n| --- |\n| ${paths(3)} |\n\n## Where it lives\n\n${paths(20)}`;
    const scattered = `# A\n\n**In short:** x.\n\n${paths(MAX_SOURCE_PATHS + 1)}`;

    assert.deepStrictEqual(readabilityProblems(gathered, true), []);
    assert.deepStrictEqual(readabilityProblems(scattered, true), ['source paths but no "## Where it lives" section', `${MAX_SOURCE_PATHS + 1} source paths in its text (at most ${MAX_SOURCE_PATHS}); move them to "Where it lives"`]);
  });
});
