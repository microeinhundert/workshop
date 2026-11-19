// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Option, String } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';
import { expect } from 'vite-plus/test';

import type { StreamFailure } from '@/shared/model/call-display';
import { NotFoundError } from '@/shared/model/errors';
import { PAGE_TOPLINE, PageFrame, type PageTopline } from '@/shared/ui/page-frame';

/**
 * The top line of a page in the library section.
 */
const LIBRARY = PAGE_TOPLINE.Section({ privacy: 'Only visible to you', section: 'Library' });

/**
 * The Studio failure a page's query ended with.
 */
const MISSING = NotFoundError.make({ message: 'This group no longer exists.' });

/**
 * Renders a library page frame with a fixed heading around a query of text, which it shows as the page content, and
 * the placeholder for an empty text.
 */
const renderFrame = (result: AsyncResult.AsyncResult<string, StreamFailure>, topline: PageTopline = LIBRARY) => {
  return render(
    createElement(PageFrame, {
      content: (text: string) => {
        return createElement('p', { id: 'content' }, text);
      },
      empty: { placeholder: createElement('p', { id: 'placeholder' }, 'Nothing yet'), when: String.isEmpty },
      heading: createElement('h1', {}, 'Your generations'),
      result,
      topline,
      width: 'library',
    }),
  );
};

/**
 * What the frame shows: the notice, the content, the empty placeholder, and whether the footer closes the page.
 */
const shown = (view: ReturnType<typeof render>) => {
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
    expect(shown(view)).toStrictEqual({ content: Option.some('A saved group'), footer: true, notice: '', placeholder: false });
    view.cleanup();
  });

  it('says that the page is loading until its query has a value', () => {
    const view = renderFrame(AsyncResult.initial(true));
    expect(shown(view)).toStrictEqual({ content: Option.none(), footer: true, notice: 'Loading…', placeholder: false });
    view.cleanup();
  });

  it('reports why the query failed inside the page chrome', () => {
    const view = renderFrame(AsyncResult.fail(MISSING));
    expect([shown(view), view.$('main span')?.textContent]).toStrictEqual([{ content: Option.none(), footer: true, notice: MISSING.message, placeholder: false }, 'Studio / Library']);
    view.cleanup();
  });

  it('keeps the fixed heading while the query has failed', () => {
    const view = renderFrame(AsyncResult.fail(MISSING));
    expect(view.$('h1')?.textContent).toBe('Your generations');
    view.cleanup();
  });

  it('reports a failed refresh above the content it last loaded', () => {
    const view = renderFrame(AsyncResult.fail(MISSING, { previousSuccess: Option.some(AsyncResult.success('A saved group')) }));
    expect(shown(view)).toStrictEqual({ content: Option.some('A saved group'), footer: true, notice: MISSING.message, placeholder: false });
    view.cleanup();
  });

  it('shows the placeholder after the content of an empty value', () => {
    const view = renderFrame(AsyncResult.success(''));
    expect(shown(view)).toStrictEqual({ content: Option.some(''), footer: true, notice: '', placeholder: true });
    view.cleanup();
  });

  it('links back to the generations from a detail page', () => {
    const view = renderFrame(AsyncResult.success('A saved group'), PAGE_TOPLINE.Back({ privacy: 'Private composition' }));
    expect(Option.fromNullishOr(view.$('main a')?.getAttribute('href'))).toStrictEqual(Option.some('/generations'));
    view.cleanup();
  });
});
