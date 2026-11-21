// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { Option, String } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { createElement } from 'remix/component';
import { render, type RenderResult } from 'remix/component/test';

import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { PAGE_TOPLINE, PageFrame, type PageTopline } from '#src/shared/ui/page-frame/page-frame.tsx';

/**
 * The top line of a page in the library section.
 */
const LIBRARY = PAGE_TOPLINE.Section({
  privacy: 'Only visible to you',
  section: 'Library',
});

/**
 * The Studio failure a page's query ended with.
 */
const MISSING = NotFoundError.make({
  message: 'This group no longer exists.',
});

/**
 * Renders a library page frame with a fixed heading around a query of text, which it shows as the page content, and
 * the placeholder for an empty text, removed when the test finishes, also after a failed assertion.
 */
const renderFrame = (result: AsyncResult.AsyncResult<string, StreamFailure>, topline: PageTopline = LIBRARY) => {
  const view = render(
    createElement(PageFrame, {
      content: (text: string) => {
        return createElement(
          'p',
          {
            id: 'content',
          },
          text,
        );
      },
      empty: {
        placeholder: createElement(
          'p',
          {
            id: 'placeholder',
          },
          'Nothing yet',
        ),
        when: String.isEmpty,
      },
      heading: createElement('h1', {}, 'Your generations'),
      result,
      topline,
      width: 'library',
    }),
  );

  onTestFinished(view.cleanup);

  return view;
};

/**
 * What the frame shows: the notice, the content, the empty placeholder, and whether the footer closes the page.
 */
const shown = (view: RenderResult) => {
  return {
    content: Option.map(Option.fromNullOr(view.$('#content')), (element) => {
      return element.textContent;
    }),
    footer: view.$('footer') !== null,
    notice: view.$('#page-notice')?.textContent,
    placeholder: view.$('#placeholder') !== null,
  };
};

describe('Page frame', () => {
  it('shows the content of a loaded query without a notice', () => {
    const view = renderFrame(AsyncResult.success('A saved group'));

    assert.deepStrictEqual(shown(view), {
      content: Option.some('A saved group'),
      footer: true,
      notice: '',
      placeholder: false,
    });
  });

  it('says that the page is loading until its query has a value', () => {
    const view = renderFrame(AsyncResult.initial(true));

    assert.deepStrictEqual(shown(view), {
      content: Option.none(),
      footer: true,
      notice: 'Loading…',
      placeholder: false,
    });
  });

  it('reports why the query failed inside the page chrome', () => {
    const view = renderFrame(AsyncResult.fail(MISSING));

    assert.deepStrictEqual(shown(view), {
      content: Option.none(),
      footer: true,
      notice: MISSING.message,
      placeholder: false,
    });
    assert.strictEqual(view.$('main span')?.textContent, 'Studio / Library');
  });

  it('keeps the fixed heading while the query has failed', () => {
    const view = renderFrame(AsyncResult.fail(MISSING));

    assert.strictEqual(view.$('h1')?.textContent, 'Your generations');
  });

  it('reports a failed refresh above the content it last loaded', () => {
    const view = renderFrame(
      AsyncResult.fail(MISSING, {
        previousSuccess: Option.some(AsyncResult.success('A saved group')),
      }),
    );

    assert.deepStrictEqual(shown(view), {
      content: Option.some('A saved group'),
      footer: true,
      notice: MISSING.message,
      placeholder: false,
    });
  });

  it('shows the placeholder after the content of an empty value', () => {
    const view = renderFrame(AsyncResult.success(''));

    assert.deepStrictEqual(shown(view), {
      content: Option.some(''),
      footer: true,
      notice: '',
      placeholder: true,
    });
  });

  it('links back to the generations from a detail page', () => {
    const view = renderFrame(
      AsyncResult.success('A saved group'),
      PAGE_TOPLINE.Back({
        privacy: 'Private composition',
      }),
    );

    assert.strictEqual(view.$('main a')?.getAttribute('href'), '/generations');
  });
});
