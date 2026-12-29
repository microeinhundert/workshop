import { Effect, Number } from 'effect';
import { Base64 } from 'effect/encoding';

import { awaited } from '#src/shared/lib/test-browser.ts';
import { changedPixels } from '#src/shared/model/changed-pixels.ts';
import type { WindowPart } from '#src/shared/model/window-part.ts';

/**
 * How far round an element a mark of the focus may lie, in CSS pixels.
 */
const RING_ROOM = 8;

/**
 * The part of the window in which an element shows that it has the focus.
 */
const partOf = (element: Element): WindowPart => {
  const { bottom, left, right, top } = element.getBoundingClientRect();
  const x = Number.max(0, Math.floor(left - RING_ROOM));
  const y = Number.max(0, Math.floor(top - RING_ROOM));

  return {
    height: Number.max(1, Number.min(innerHeight, Math.ceil(bottom + RING_ROOM)) - y),
    width: Number.max(1, Number.min(innerWidth, Math.ceil(right + RING_ROOM)) - x),
    x,
    y,
  };
};

/**
 * The values of the pixels of a part of the window as it is now.
 */
const pixelsOf = Effect.fn('pixelsOf')(function* (part: WindowPart) {
  const { commands } = yield* awaited('loaded its commands', () => {
    return import('vitest/browser');
  });

  const encoded = yield* awaited('taken a picture of what has the focus', () => {
    return commands.pictureOfPart(part);
  });

  const bytes = yield* Effect.orDie(Effect.fromResult(Base64.decode(encoded)));

  const picture = yield* awaited('read that picture', () => {
    return createImageBitmap(new Blob([new Uint8Array(bytes)]));
  });

  const canvas = new OffscreenCanvas(picture.width, picture.height);
  const context = yield* Effect.orDie(Effect.fromNullishOr(canvas.getContext('2d')));

  context.drawImage(picture, 0, 0);

  return context.getImageData(0, 0, picture.width, picture.height).data;
});

/**
 * How many pixels the focus changes at the element that has it, which has it
 * again afterwards. Meanwhile another one has it, which has nothing to see.
 */
export const changeByFocus = Effect.fn('changeByFocus')(function* (element: HTMLElement, other: HTMLElement) {
  const part = partOf(element);
  const focused = yield* pixelsOf(part);

  other.focus({
    preventScroll: true,
  });
  const unfocused = yield* pixelsOf(part);

  element.focus({
    preventScroll: true,
  });

  return changedPixels(unfocused, focused);
});
