// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect, MutableRef, Option, Tuple } from 'effect';

import { Slides } from '#src/shared/ui/snap-strip/follow-slides.ts';
import { type ScrollingStrip, STEP_ATTRIBUTE } from '#src/shared/ui/snap-strip/slide-steps.ts';

/**
 * The element of `view` that `selector` finds, which the test renders.
 */
const elementAt = (view: ParentNode, selector: string) => {
  return Option.getOrThrow(Option.fromNullOr(view.querySelector(selector)));
};

/**
 * What a strip double was asked to do: each scroll it made and each slide it brought into view.
 */
interface Requests {
  readonly scrolls: readonly (readonly [string, ScrollToOptions])[];
  readonly shown: readonly number[];
}

/**
 * A strip double of three slides, 400 pixels wide, scrolled to `scrollLeft`, which records what it is asked to do.
 */
const stripDouble = (scrollLeft: number) => {
  const requests = MutableRef.make<Requests>({
    scrolls: [],
    shown: [],
  });

  /**
   * Records a scroll of `kind`: `to` an offset or `by` a distance.
   */
  const scroll = (kind: string) => {
    return (options: ScrollToOptions) => {
      MutableRef.update(requests, ({ scrolls, shown }) => {
        return {
          scrolls: [...scrolls, Tuple.make(kind, options)],
          shown,
        };
      });
    };
  };

  const strip: ScrollingStrip = {
    children: {
      item: (index) => {
        if (index < 0 || index >= 3) {
          return null;
        }

        return {
          scrollIntoView: () => {
            MutableRef.update(requests, ({ scrolls, shown }) => {
              return {
                scrolls,
                shown: [...shown, index],
              };
            });
          },
        };
      },
    },
    clientWidth: 400,
    scrollBy: scroll('by'),
    scrollLeft,
    scrollTo: scroll('to'),
  };

  return {
    requests,
    strip,
  };
};

/**
 * A key press double of `key`, which records whether the strip took it from the browser; `taken` marks one a slide's
 * content already took.
 */
const keyPress = (key: string, taken = false) => {
  const prevented = MutableRef.make(false);

  return {
    event: {
      defaultPrevented: taken,
      key,
      preventDefault: () => {
        MutableRef.set(prevented, true);
      },
    },
    prevented,
  };
};

layer(TestHost.layer())('SnapStrip steps', (it) => {
  it('snaps the strip at once to a slide it does not show, and leaves it where it shows that slide', () => {
    const { requests, strip } = stripDouble(400);

    Slides.snapTo(strip, 1);
    Slides.snapTo(strip, 2);

    assert.deepStrictEqual(MutableRef.get(requests).scrolls, [
      [
        'to',
        {
          behavior: 'instant',
          left: 800,
        },
      ],
    ]);
  });

  it('moves the strip a whole slide for the arrow keys and leaves every other key to the browser', () => {
    const { requests, strip } = stripDouble(400);
    const left = keyPress('ArrowLeft');
    const right = keyPress('ArrowRight');
    const down = keyPress('ArrowDown');

    Slides.stepByKey(strip, left.event);
    Slides.stepByKey(strip, right.event);
    Slides.stepByKey(strip, down.event);

    assert.deepStrictEqual(MutableRef.get(requests).scrolls, [
      [
        'by',
        {
          left: -400,
        },
      ],
      [
        'by',
        {
          left: 400,
        },
      ],
    ]);
    assert.deepStrictEqual([MutableRef.get(left.prevented), MutableRef.get(right.prevented), MutableRef.get(down.prevented)], [true, true, false]);
  });

  it('leaves an arrow key that the content of a slide already took to that content', () => {
    const { requests, strip } = stripDouble(400);

    Slides.stepByKey(strip, keyPress('ArrowRight', true).event);

    assert.deepStrictEqual(MutableRef.get(requests).scrolls, []);
  });

  it('reports a slide once, when a scroll brings it into view, and none before the strip is laid out', () => {
    const progress = Slides.progressFrom(1);

    assert.deepStrictEqual(Slides.reportShown(stripDouble(420).strip, progress), Option.none());
    assert.deepStrictEqual(Slides.reportShown(stripDouble(700).strip, progress), Option.some(2));
    assert.deepStrictEqual(Slides.reportShown(stripDouble(800).strip, progress), Option.none());
    assert.deepStrictEqual(
      Slides.visibleSlide({
        clientWidth: 0,
        scrollLeft: 0,
      }),
      Option.none(),
    );
  });

  it('sends a second arrow press one further while the strip still heads to the first, and nothing past the end', () => {
    const { requests, strip } = stripDouble(0);
    const progress = Slides.progressFrom(0);

    Slides.stepByArrow(strip, progress, 1);
    Slides.stepByArrow(strip, progress, 1);
    Slides.stepByArrow(strip, progress, 1);

    assert.deepStrictEqual(MutableRef.get(requests).shown, [1, 2]);
    assert.deepStrictEqual(MutableRef.get(progress.heading), Option.some(2));
    assert.deepStrictEqual(
      Slides.reportShown(
        {
          clientWidth: 400,
          scrollLeft: 800,
        },
        progress,
      ),
      Option.some(2),
    );
    assert.deepStrictEqual(MutableRef.get(progress.heading), Option.none());
  });

  it.effect('reads the step of the arrow a press lands on, and none for a press elsewhere', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div.children(h.a.attr(STEP_ATTRIBUTE, '-1').children(h.span.children('Back')), h.p.children('Summer'));
      });

      assert.deepStrictEqual(Slides.arrowStep(elementAt(view, 'span')), Option.some(-1));
      assert.deepStrictEqual(Slides.arrowStep(elementAt(view, 'p')), Option.none());
    });
  });
});
