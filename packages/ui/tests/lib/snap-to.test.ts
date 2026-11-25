// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { type ComponentView, renderScoped } from '@studio/test-kit/component-views.ts';
import { Array, Effect, Option } from 'effect';
import { createElement, type Handle } from 'remix/component';

import { snapTo, visibleSlide } from '#src/lib/snap-to.ts';

/**
 * The width of one slide of the strip.
 */
const SLIDE_WIDTH = 300;

/**
 * A strip as wide as one slide, standing in for the layout happy-dom does not do.
 */
class SlideStrip extends HTMLElement {
  /**
   * The width of one slide.
   */
  override get clientWidth() {
    return SLIDE_WIDTH;
  }
}

customElements.define('slide-strip', SlideStrip);

/**
 * Props of {@link StripProbe}: the child the strip brings into view.
 */
interface StripProbeProps {
  readonly index: number;
}

/**
 * A strip of three slides that snaps to one of them.
 */
const StripProbe = (handle: Handle<StripProbeProps>) => {
  return () => {
    return createElement(
      'slide-strip',
      {
        id: 'strip',
        mix: snapTo(handle.props.index),
      },
      createElement('div', {}, 'One'),
      createElement('div', {}, 'Two'),
      createElement('div', {}, 'Three'),
    );
  };
};

/**
 * Renders the strip snapped to a slide.
 */
const renderStrip = (index: number) => {
  return renderScoped(
    createElement(StripProbe, {
      index,
    }),
  );
};

/**
 * How far the strip is scrolled.
 */
const scrolled = (view: ComponentView) => {
  return view.$('#strip')?.scrollLeft;
};

describe('Snap to', () => {
  it.effect('scrolls the strip by one host width per slide before the named slide', () => {
    return Effect.gen(function* () {
      const view = yield* renderStrip(2);

      assert.strictEqual(scrolled(view), 2 * SLIDE_WIDTH);
    });
  });

  it.effect('scrolls nothing when the named slide is already in view', () => {
    return Effect.gen(function* () {
      const view = yield* renderStrip(0);
      view.$('#strip')?.scrollTo({
        left: 1.6 * SLIDE_WIDTH,
      });

      view.root.render(
        createElement(StripProbe, {
          index: 2,
        }),
      );
      view.root.flush();

      assert.strictEqual(scrolled(view), 1.6 * SLIDE_WIDTH);
    });
  });

  it('names the slide nearest to where the strip is scrolled', () => {
    assert.deepStrictEqual(
      Array.map([0, 140, 160, 600], (scrollLeft) => {
        return visibleSlide({
          clientWidth: SLIDE_WIDTH,
          scrollLeft,
        });
      }),
      [Option.some(0), Option.some(0), Option.some(1), Option.some(2)],
    );
  });

  it('names no slide of a strip that has no width yet', () => {
    assert.deepStrictEqual(
      visibleSlide({
        clientWidth: 0,
        scrollLeft: 0,
      }),
      Option.none(),
    );
  });

  it.effect('leaves where the strip was scrolled to while the named slide stays the same', () => {
    return Effect.gen(function* () {
      const view = yield* renderStrip(1);
      view.$('#strip')?.scrollTo({
        left: 0,
      });

      view.root.render(
        createElement(StripProbe, {
          index: 1,
        }),
      );
      view.root.flush();

      assert.strictEqual(scrolled(view), 0);
    });
  });
});
