import { assert, describe, it } from '@effect/vitest';

import { boxesIn, intentionsIn, namedIn } from '#src/features/tracker/model/tracker-text.ts';

describe('the text of the tracker', () => {
  describe('boxesIn', () => {
    it('counts the boxes of a task list and those not ticked, whatever its mark', () => {
      assert.deepStrictEqual(boxesIn('Text\n\n- [x] one\n* [X] two\n  + [ ] three\n1. [ ] four\n'), {
        all: 4,
        unticked: 2,
      });
    });

    it('counts no box shown in code, fenced or in a line', () => {
      assert.deepStrictEqual(boxesIn('```md\n- [ ] an example\n```\n\n- [x] a `- [ ] box` is ticked\n\n~~~\n- [ ] never closed'), {
        all: 1,
        unticked: 0,
      });
    });
  });

  describe('what a text hides', () => {
    it.each([
      { hidden: 'a comment', text: '<!-- - [ ] one\nCloses #3 -->' },
      { hidden: 'a comment never closed', text: '<!--\n- [ ] one\nCloses #3' },
      { hidden: 'a fence in a list', text: '- a step\n\n    ```\n- [ ] one\nCloses #3\n    ```' },
      { hidden: 'a fence beside its mark', text: '- ```md\n- [ ] one\nCloses #3\n  ```' },
      { hidden: 'code between two backticks', text: '``Closes #3``' },
      { hidden: 'code over a line break', text: '`it says\nCloses #3`' },
      { hidden: 'a word before code', text: 'Fixes `parse` #3' },
      { hidden: 'a word with a hyphen', text: 'auto-close #3' },
    ])('is not read: $hidden', ({ text }) => {
      const whole = `${text}\n\n- [x] done\n`;

      assert.strictEqual(boxesIn(whole).unticked, 0);
      assert.deepStrictEqual(intentionsIn(whole).closes, []);
    });

    it('ends with it: what follows code in one line of three backticks is read', () => {
      const text = '```npm run check```\n- [ ] one\nCloses #3';

      assert.strictEqual(boxesIn(text).unticked, 1);
      assert.deepStrictEqual(intentionsIn(text).closes, [3]);
    });
  });

  describe('namedIn', () => {
    it('gives every number once', () => {
      assert.deepStrictEqual(namedIn('#12, (#7) and #12 again; no #number, &#39;, #8f8f8f or owner/name#9'), [12, 7]);
    });
  });

  describe('intentionsIn', () => {
    it('reads every form of a closing keyword, and all numbers after one', () => {
      assert.deepStrictEqual(intentionsIn('Closes #1, #2 and #3\nfixed: #4, and #5\nRESOLVES #6'), {
        closes: [1, 2, 3, 4, 5, 6],
        partOf: [],
      });
    });

    it('keeps what a pull request is a part of apart, with what is missing after it', () => {
      assert.deepStrictEqual(intentionsIn('Closes #1.\nPart of #2: the list of #9 is missing\nPart of #3 and #4'), {
        closes: [1],
        partOf: [2, 3, 4],
      });
    });

    it('takes no plain mention, no code, no other word and no issue of another repository', () => {
      assert.deepStrictEqual(intentionsIn('See #1, not covered (#2). `Closes #3`. Encloses #4. Fixes owner/name#5.\n\n```\nCloses #6\n```\n'), {
        closes: [],
        partOf: [],
      });
    });
  });
});
