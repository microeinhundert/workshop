import { assert, describe, it } from '@effect/vitest';

import { DOCS_REASON_LINE, statesDocsReason } from '#src/features/public-surface/model/docs-reason.ts';

describe('The reason why no doc changes', () => {
  it.each([
    { name: 'as the whole text', text: 'No docs change: every help text stays the same.' },
    { name: 'between other lines', text: '## Summary\n\nFiles move.\n\nNo docs change: only files are renamed.\n\nCloses #1' },
    { name: 'with the line ends of a web form', text: 'Files move.\r\n\r\nNo docs change: only files are renamed.\r\n\r\nCloses #1\r\n' },
    { name: 'in another case', text: 'no docs change: Files are renamed' },
    { name: 'with a word of the marker in it', text: 'No docs change: no page names these files' },
    { name: 'as an item of a list', text: '- No docs change: only files are renamed' },
    { name: 'with a bold marker', text: '**No docs change:** only files are renamed' },
    { name: 'after a line that gives none', text: 'No docs change:\nNo docs change: only files are renamed' },
  ])('is given $name', ({ text }) => {
    assert.isTrue(statesDocsReason(text));
  });

  it.each([
    { name: 'an empty text', text: '' },
    { name: 'a text without the line', text: 'No docs page changes, since only files are renamed.' },
    { name: 'the bare marker', text: 'No docs change' },
    { name: 'an empty reason', text: 'No docs change:   ' },
    { name: 'a reason on the next line', text: 'No docs change:\nonly files are renamed' },
    {
      name: 'the line of the refusal as it stands',
      text: DOCS_REASON_LINE,
    },
    { name: 'a placeholder of several words', text: 'No docs change: <why no page has to say anything new>' },
    { name: 'the words of the placeholder without its brackets', text: 'No docs change: the reason why' },
    { name: 'a placeholder in other brackets', text: 'No docs change: [your reason here]' },
    { name: 'a placeholder that is not closed', text: 'No docs change: <only files are renamed' },
    { name: 'the words of the refusal', text: 'No docs change: no page has to say anything new' },
    { name: 'a note to fill it in', text: 'No docs change: TODO fill in' },
    { name: 'a single word', text: 'No docs change: refactoring' },
    { name: 'a sign and a number', text: 'No docs change: - #3520' },
    { name: 'a filler', text: 'No docs change: N/A' },
    { name: 'a line in a comment', text: '<!--\nNo docs change: only files are renamed\n-->' },
    { name: 'a comment as the reason', text: 'No docs change: <!-- say here why none does -->' },
    { name: 'a line in a code block', text: '```\nNo docs change: only files are renamed\n```' },
    { name: 'the line within a sentence', text: 'Write "No docs change: only files are renamed".' },
    { name: 'a quoted line', text: '> No docs change: only files are renamed' },
  ])('is not given by $name', ({ text }) => {
    assert.isFalse(statesDocsReason(text));
  });
});
