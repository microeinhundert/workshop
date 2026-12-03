import { assert, describe, it } from '@effect/vitest';
import { Option, Record } from 'effect';

import { isSelectedPage, parseSelection, restrictBudget, selectedPages } from '#src/features/capture/model/state-selection.ts';

/**
 * A budget of two states, as a capture of every state leaves it.
 */
const BUDGET = {
  bundle: {
    cssGzipBytes: 300,
    jsGzipBytes: 1000,
  },
  interactions: {
    'library/viewer': {
      inp: 48,
    },
    'no-key/menu': {
      inp: 30,
    },
  },
  loads: {
    'library/home': {
      cls: 0,
      fcp: 100,
      lcp: 150,
      tbt: 0,
      ttfb: 30,
    },
    'library/result': {
      cls: 0,
      fcp: 100,
      lcp: 150,
      tbt: 0,
      ttfb: 30,
    },
    'no-key/home': {
      cls: 0,
      fcp: 100,
      lcp: 150,
      tbt: 0,
      ttfb: 30,
    },
  },
};

describe('State selection', () => {
  it('reads a folder alone as the whole state and folder/state as one page of it', () => {
    assert.deepStrictEqual(parseSelection('library'), {
      folder: 'library',
      page: Option.none(),
    });
    assert.deepStrictEqual(parseSelection('library/viewer-failed'), {
      folder: 'library',
      page: Option.some('viewer-failed'),
    });
  });

  it('names the pages of a folder only when every selection of it names one', () => {
    const pages = [parseSelection('library/home'), parseSelection('library/viewer'), parseSelection('no-key')];
    const whole = [parseSelection('library/home'), parseSelection('library')];

    assert.deepStrictEqual(selectedPages(pages, 'library'), Option.some(['home', 'viewer']));
    assert.deepStrictEqual(selectedPages(pages, 'no-key'), Option.none());
    assert.deepStrictEqual(selectedPages(whole, 'library'), Option.none());
  });

  it('captures every page when no pages are named, and only the named ones otherwise', () => {
    assert.isTrue(isSelectedPage(Option.none(), 'home'));
    assert.isTrue(isSelectedPage(Option.some(['home']), 'home'));
    assert.isFalse(isSelectedPage(Option.some(['home']), 'viewer'));
  });

  it('keeps of the budget only the loads and interactions of the selected states and pages', () => {
    const restricted = restrictBudget(BUDGET, [parseSelection('library/home'), parseSelection('no-key')]);

    assert.deepStrictEqual(Record.keys(restricted.loads), ['library/home', 'no-key/home']);
    assert.deepStrictEqual(Record.keys(restricted.interactions), ['no-key/menu']);
    assert.deepStrictEqual(restricted.bundle, BUDGET.bundle);
  });

  it('keeps the whole budget when nothing is selected', () => {
    assert.deepStrictEqual(restrictBudget(BUDGET, []), BUDGET);
  });
});
