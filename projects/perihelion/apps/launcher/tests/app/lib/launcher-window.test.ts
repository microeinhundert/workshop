import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, MutableRef } from 'effect';

import { launcherWindow, WINDOW_OPTIONS } from '#src/app/lib/launcher-window.ts';
import { fakePage, fakeWindow, preventable } from '#tests/helpers/fake-shell.ts';

/**
 * Opens the Launcher's window around a fake page: gives what the page asked for and got, and what sends it an event.
 */
const openedPage = Effect.gen(function* () {
  const deeds = MutableRef.make<readonly string[]>([]);

  const { emit, page } = fakePage((deed) => {
    MutableRef.update(deeds, Array.append(deed));
  });

  yield* launcherWindow(() => {
    return fakeWindow(Function.constVoid, page);
  });

  return {
    deeds,
    emit,
  };
});

describe('the window of the Launcher', () => {
  it.effect('denies its page new windows and everything the page asks the system for but to copy a text', () => {
    return Effect.gen(function* () {
      const { deeds } = yield* openedPage;

      assert.deepStrictEqual(MutableRef.get(deeds), ['new window: deny', 'media held: false', 'clipboard-read held: false', 'clipboard-sanitized-write held: true', 'media given: false', 'clipboard-read given: false', 'clipboard-sanitized-write given: true']);
    });
  });

  it.effect.each([
    {
      isRefused: true,
      url: 'https://elsewhere.test/',
    },
    {
      isRefused: true,
      url: 'launcher://elsewhere/',
    },
    {
      isRefused: true,
      url: 'launcher://app.elsewhere.test/',
    },
    {
      isRefused: false,
      url: 'launcher://app/',
    },
  ])('refuses its page to go to $url: $isRefused', ({ isRefused, url }) => {
    return Effect.gen(function* () {
      const { emit } = yield* openedPage;
      const navigation = preventable(url);
      const redirect = preventable(url);

      emit('will-frame-navigate', navigation.event);
      emit('will-redirect', redirect.event);

      assert.strictEqual(navigation.isPrevented(), isRefused);
      assert.strictEqual(redirect.isPrevented(), isRefused);
    });
  });

  it.effect('lets its page hold no other page', () => {
    return Effect.gen(function* () {
      const { emit } = yield* openedPage;
      const attachment = preventable();

      emit('will-attach-webview', attachment.event);

      assert.isTrue(attachment.isPrevented());
    });
  });

  it.effect('takes no harm from the person closing it while its page loads', () => {
    return Effect.gen(function* () {
      const { page } = fakePage(Function.constVoid);

      const opening = launcherWindow(() => {
        return fakeWindow(Function.constVoid, page, true);
      });

      const exit = yield* Effect.exit(opening);

      assert.strictEqual(exit._tag, 'Success');
    });
  });

  it("places the first of the Mac's buttons as far from the left edge as from the top", () => {
    const { trafficLightPosition } = WINDOW_OPTIONS;

    // Where the Mac draws a button's circle within the button's own place.
    const inset = {
      x: 1,
      y: 2,
    };

    assert.isDefined(trafficLightPosition);
    assert.strictEqual(trafficLightPosition.x + inset.x, trafficLightPosition.y + inset.y);
  });

  it('opens between its smallest and its largest size, and never fills the screen', () => {
    const { fullscreenable, height, maxHeight, maxWidth, minHeight, minWidth, width } = WINDOW_OPTIONS;

    assert.deepStrictEqual([minWidth, width, maxWidth], [960, 1152, 1440]);
    assert.deepStrictEqual([minHeight, height, maxHeight], [600, 720, 900]);
    assert.isFalse(fullscreenable);
  });

  it('keeps its page away from Node and from Electron', () => {
    assert.nestedPropertyVal(WINDOW_OPTIONS, 'webPreferences.contextIsolation', true);
    assert.nestedPropertyVal(WINDOW_OPTIONS, 'webPreferences.nodeIntegration', false);
    assert.nestedPropertyVal(WINDOW_OPTIONS, 'webPreferences.sandbox', true);
    assert.notNestedProperty(WINDOW_OPTIONS, 'webPreferences.preload');
  });
});
