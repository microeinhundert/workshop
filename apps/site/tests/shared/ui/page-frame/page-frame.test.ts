// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { Option, String } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { createElement } from 'remix/component';
import { render, type RenderResult } from 'remix/component/test';

import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { PageFrame } from '#src/shared/ui/page-frame/page-frame.tsx';

/**
 * The Studio failure a page's query ended with.
 */
const MISSING = NotFoundError.make({
  message: 'This group no longer exists.',
});

/**
 * Renders a page frame with a fixed heading around a query of text, which it shows as the page content, the
 * placeholder for an empty text and a skeleton for the loading query, removed when the test finishes, also after a failed assertion.
 */
const renderFrame = (result: AsyncResult.AsyncResult<string, StreamFailure>) => {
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
      skeleton: createElement('div', {
        id: 'skeleton',
      }),
    }),
  );

  onTestFinished(view.cleanup);

  return view;
};

/**
 * What the frame shows: the notice, the content and the empty placeholder.
 */
const shown = (view: RenderResult) => {
  return {
    content: Option.map(Option.fromNullOr(view.$('#content')), (element) => {
      return element.textContent;
    }),
    notice: view.$('#page-notice')?.textContent,
    placeholder: view.$('#placeholder') !== null,
  };
};

describe('Page frame', () => {
  it('shows the content of a loaded query without a notice', () => {
    const view = renderFrame(AsyncResult.success('A saved group'));

    assert.deepStrictEqual(shown(view), {
      content: Option.some('A saved group'),
      notice: '',
      placeholder: false,
    });
  });

  it('says that the page is loading until its query has a value', () => {
    const view = renderFrame(AsyncResult.initial(true));

    assert.deepStrictEqual(shown(view), {
      content: Option.none(),
      notice: 'Loading…',
      placeholder: false,
    });
  });

  it('shows the skeleton while its query loads, leaving the loading notice to screen readers', () => {
    const view = renderFrame(AsyncResult.initial(true));

    assert.isNotNull(view.$('#skeleton'));
    assert.include(view.$('#page-notice')?.className, 'quiet');
  });

  it('shows no skeleton once the query has failed or has a value', () => {
    const failed = renderFrame(AsyncResult.fail(MISSING));
    const loaded = renderFrame(AsyncResult.success('A saved group'));

    assert.deepStrictEqual([failed.$('#skeleton'), loaded.$('#skeleton')], [null, null]);
  });

  it('reports why the query failed inside the main landmark', () => {
    const view = renderFrame(AsyncResult.fail(MISSING));

    assert.deepStrictEqual(shown(view), {
      content: Option.none(),
      notice: MISSING.message,
      placeholder: false,
    });
    assert.strictEqual(view.$('main#main #page-notice')?.textContent, MISSING.message);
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
      notice: MISSING.message,
      placeholder: false,
    });
  });

  it('shows the placeholder after the content of an empty value', () => {
    const view = renderFrame(AsyncResult.success(''));

    assert.deepStrictEqual(shown(view), {
      content: Option.some(''),
      notice: '',
      placeholder: true,
    });
  });
});
