// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { BrowserHost, Html } from '@effect/ui/html';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, describe, it as inDocument, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { settled } from '@studio/test-kit/component-views.ts';
import { Duration, Effect, Option, Schema } from 'effect';

import { PanZoom } from '#src/primitives/pan-zoom/pan-zoom.ts';
import { TrackZoomGestures } from '#src/primitives/pan-zoom/zoom-gestures.ts';
import { reducedMotionCss } from '#tests/helpers/reduced-motion.ts';

import styles from '#src/primitives/pan-zoom/pan-zoom.module.css';

/**
 * What the gallery under test hears: a press of its button that takes the picture off screen.
 */
const GalleryMessage = UiSchema.TaggedEnum({
  ClickedAway: {},
});

/**
 * A gallery whose one picture zooms and pans in its frame until its button takes it off screen.
 */
const Gallery = Html.component({
  message: GalleryMessage,
  model: Schema.Boolean,
  name: 'Gallery',
}).make({
  init: () => {
    return true;
  },
  update: {
    ClickedAway: ($) => {
      return $.set(false);
    },
  },
  view: (h, isShown) => {
    return h.main.children(
      h.div.children(
        PanZoom(h, {
          props: {
            isShown,
            label: 'Zoomable picture',
          },
          view: h.img.attrs({
            alt: 'A lighthouse',
            src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
          }),
        }).attr('id', 'frame'),
      ),
      h.button.attr('id', 'away').on('click', GalleryMessage.ClickedAway()).children('Away'),
    );
  },
});

layer(TestHost.layer())('PanZoom', (it) => {
  it.effect('names the frame as a group, makes it focusable, announces its keys and follows whether it is on screen', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(Gallery, {});

      scene
        .expectMount(
          TrackZoomGestures({
            isShown: true,
          }),
        )
        .expect(
          HtmlLocator.role('group', {
            name: 'Zoomable picture',
          }),
        )
        .toHaveAttribute('tabindex', '0')
        .expect(
          HtmlLocator.role('group', {
            name: 'Zoomable picture',
          }),
        )
        .toHaveAttribute('aria-keyshortcuts', '+ - 0')
        .click(
          HtmlLocator.role('button', {
            name: 'Away',
          }),
        )
        .expectMount(
          TrackZoomGestures({
            isShown: false,
          }),
        );
    });
  });
});

/**
 * Mounts the gallery in a container of the document for as long as the scope lives, and gives its frame.
 */
const mountGallery = Effect.gen(function* () {
  const container = yield* Effect.acquireRelease(
    Effect.sync(() => {
      const element = document.createElement('div');

      document.body.append(element);

      return element;
    }),
    (element) => {
      return Effect.sync(() => {
        element.remove();
      });
    },
  );

  yield* BrowserHost.mountEffect(Gallery, {}, container);
  yield* settled(() => {
    return container.querySelector('#frame') !== null;
  });
  // The mount's listeners attach on its own fiber once the element is drawn, which nothing on the page shows, so the
  // test gives them this long.
  yield* Effect.sleep(Duration.millis(20));

  return {
    container,
    frame: Option.getOrThrow(Option.fromNullOr(container.querySelector<HTMLElement>('#frame'))),
  };
});

/**
 * Sends an event to the frame and gives it, so a test can tell whether the frame took it from the page.
 */
const send = <Sent extends Event>(frame: HTMLElement, event: Sent) => {
  frame.dispatchEvent(event);

  return event;
};

/**
 * A pointer event of one pointer at a place along the horizontal axis.
 */
const pointer = (type: string, pointerId: number, clientX: number) => {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    pointerId,
  });
};

/**
 * A key press on the frame.
 */
const key = (name: string) => {
  return new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    key: name,
  });
};

/**
 * A double click on the frame.
 */
const DOUBLE_CLICK = () => {
  return new MouseEvent('dblclick', {
    bubbles: true,
    cancelable: true,
  });
};

/**
 * The scale the frame is drawn at, and whether it is marked zoomed.
 */
const drawn = (frame: HTMLElement) => {
  return [frame.style.getPropertyValue('--zoom-scale'), frame.dataset.zoomed !== undefined];
};

describe('PanZoom in the document', () => {
  inDocument.live('zooms in on a double click and back out on a second', () => {
    return Effect.gen(function* () {
      const { frame } = yield* mountGallery;

      send(frame, DOUBLE_CLICK());
      const zoomed = drawn(frame);
      send(frame, DOUBLE_CLICK());

      assert.deepStrictEqual(
        [zoomed, drawn(frame)],
        [
          ['2.5', true],
          ['1', false],
        ],
      );
    }).pipe(Effect.scoped);
  });

  inDocument.live('zooms by how far two pressed pointers spread', () => {
    return Effect.gen(function* () {
      const { frame } = yield* mountGallery;

      send(frame, pointer('pointerdown', 1, 0));
      send(frame, pointer('pointerdown', 2, 10));
      send(frame, pointer('pointermove', 2, 20));

      assert.deepStrictEqual(drawn(frame), ['2', true]);
    }).pipe(Effect.scoped);
  });

  inDocument.live('leaves a drag over a picture drawn as it is to the page and takes one over a zoomed picture', () => {
    return Effect.gen(function* () {
      const { frame } = yield* mountGallery;

      send(frame, pointer('pointerdown', 1, 0));
      const unzoomed = send(frame, pointer('pointermove', 1, 40));
      send(frame, pointer('pointerup', 1, 40));
      send(frame, DOUBLE_CLICK());
      send(frame, pointer('pointerdown', 1, 0));
      const zoomed = send(frame, pointer('pointermove', 1, 40));
      send(frame, pointer('pointerup', 1, 40));
      const lifted = send(frame, pointer('pointermove', 1, 80));

      assert.deepStrictEqual([unzoomed.defaultPrevented, zoomed.defaultPrevented, lifted.defaultPrevented], [false, true, false]);
    }).pipe(Effect.scoped);
  });

  inDocument.live('zooms with + and - and draws the picture as it is again with 0', () => {
    return Effect.gen(function* () {
      const { frame } = yield* mountGallery;

      send(frame, key('+'));
      const zoomedIn = drawn(frame);
      send(frame, key('='));
      send(frame, key('-'));
      const zoomedOut = drawn(frame);
      send(frame, key('0'));

      assert.deepStrictEqual(
        [zoomedIn, zoomedOut, drawn(frame)],
        [
          ['1.5', true],
          ['1.5', true],
          ['1', false],
        ],
      );
    }).pipe(Effect.scoped);
  });

  inDocument.live('leaves the arrow keys to the page until the picture is zoomed, then takes them to pan it', () => {
    return Effect.gen(function* () {
      const { frame } = yield* mountGallery;

      const unzoomed = send(frame, key('ArrowRight'));
      send(frame, key('+'));
      const zoomed = send(frame, key('ArrowRight'));
      const other = send(frame, key('Enter'));

      assert.deepStrictEqual([unzoomed.defaultPrevented, zoomed.defaultPrevented, other.defaultPrevented], [false, true, false]);
    }).pipe(Effect.scoped);
  });

  inDocument.live('draws the picture as it is again once it is taken off screen', () => {
    return Effect.gen(function* () {
      const { container, frame } = yield* mountGallery;

      send(frame, DOUBLE_CLICK());
      container.querySelector<HTMLElement>('#away')?.click();
      yield* settled(() => {
        return frame.dataset.zoomed === undefined;
      });

      assert.deepStrictEqual(drawn(frame), ['1', false]);
    }).pipe(Effect.scoped);
  });

  inDocument.live('passes every accessibility check and holds still under reduced motion', () => {
    return Effect.gen(function* () {
      const { container } = yield* mountGallery;

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
      assert.include(reducedMotionCss(), `.${styles.zoom} { transition: none; }`);
    }).pipe(Effect.scoped);
  });
});
