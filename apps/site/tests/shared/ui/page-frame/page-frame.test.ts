// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { click, quiet, settled } from '@studio/test-kit/component-views.ts';
import { Effect, Option, String } from 'effect';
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
 * A page frame with a fixed heading around a query of text, which it shows as the page content, the placeholder for
 * an empty text and a skeleton for the loading query.
 */
const frameOf = (result: AsyncResult.AsyncResult<string, StreamFailure>) => {
  return createElement(PageFrame, {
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
  });
};

/**
 * Renders the page frame of a query, removed when the test finishes, also after a failed assertion.
 */
const renderFrame = (result: AsyncResult.AsyncResult<string, StreamFailure>) => {
  const view = result.pipe(frameOf, render);

  onTestFinished(view.cleanup);

  return view;
};

/**
 * The text of the toast the frame shows at the top of the screen, if it shows one.
 */
const toastText = (view: RenderResult) => {
  return Option.map(Option.fromNullOr(view.$('main#main [data-tone]')), (toast) => {
    return toast.textContent;
  });
};

/**
 * What the frame shows: its toast, the content and the empty placeholder.
 */
const shown = (view: RenderResult) => {
  return {
    content: Option.map(Option.fromNullOr(view.$('#content')), (element) => {
      return element.textContent;
    }),
    placeholder: view.$('#placeholder') !== null,
    toast: toastText(view),
  };
};

describe('Page frame', () => {
  it('shows the content of a loaded query without a toast', () => {
    const view = renderFrame(AsyncResult.success('A saved group'));

    assert.deepStrictEqual(shown(view), {
      content: Option.some('A saved group'),
      placeholder: false,
      toast: Option.none(),
    });
  });

  it('shows the skeleton while its query loads, leaving the loading notice to screen readers', () => {
    const view = renderFrame(AsyncResult.initial(true));

    assert.isNotNull(view.$('#skeleton'));
    assert.strictEqual(view.$('#page-notice')?.textContent, 'Loading…');
    assert.include(view.$('#page-notice')?.className, 'quiet');
    assert.isTrue(Option.isNone(toastText(view)));
  });

  it('shows no skeleton once the query has failed or has a value', () => {
    const failed = renderFrame(AsyncResult.fail(MISSING));
    const loaded = renderFrame(AsyncResult.success('A saved group'));

    assert.deepStrictEqual([failed.$('#skeleton'), loaded.$('#skeleton')], [null, null]);
  });

  it.live('reports why the query failed in a failure toast inside the main landmark', () => {
    return Effect.gen(function* () {
      const view = renderFrame(AsyncResult.fail(MISSING));

      yield* settled(() => {
        return Option.isSome(toastText(view));
      });

      assert.deepStrictEqual(shown(view), {
        content: Option.none(),
        placeholder: false,
        toast: Option.some(MISSING.message),
      });
      assert.strictEqual(view.$('main#main [data-tone]')?.dataset.tone, 'failure');
    });
  });

  it.live('keeps a dismissed failure toast closed while the query stays failed', () => {
    return Effect.gen(function* () {
      const view = renderFrame(AsyncResult.fail(MISSING));

      yield* settled(() => {
        return Option.isSome(toastText(view));
      });

      yield* click(view, 'main#main [data-tone] button', (current) => {
        return Option.isNone(toastText(current));
      });
      yield* Effect.promise(() => {
        return view.act(() => {
          view.root.render(frameOf(AsyncResult.fail(MISSING)));
        });
      });
      yield* quiet(() => {
        return Option.isSome(toastText(view));
      });

      assert.isTrue(Option.isNone(toastText(view)));
    });
  });

  it('keeps the fixed heading while the query has failed', () => {
    const view = renderFrame(AsyncResult.fail(MISSING));

    assert.strictEqual(view.$('h1')?.textContent, 'Your generations');
  });

  it.live('reports a failed refresh in a toast above the content it last loaded', () => {
    return Effect.gen(function* () {
      const view = renderFrame(
        AsyncResult.fail(MISSING, {
          previousSuccess: Option.some(AsyncResult.success('A saved group')),
        }),
      );

      yield* settled(() => {
        return Option.isSome(toastText(view));
      });

      assert.deepStrictEqual(shown(view), {
        content: Option.some('A saved group'),
        placeholder: false,
        toast: Option.some(MISSING.message),
      });
    });
  });

  it('shows the placeholder after the content of an empty value', () => {
    const view = renderFrame(AsyncResult.success(''));

    assert.deepStrictEqual(shown(view), {
      content: Option.some(''),
      placeholder: true,
      toast: Option.none(),
    });
  });
});
