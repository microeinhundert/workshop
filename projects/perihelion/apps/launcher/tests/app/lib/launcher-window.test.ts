import { assert, describe, it } from '@effect/vitest';
import { Array, Function, MutableRef } from 'effect';

import { guardPage, WINDOW_OPTIONS } from '#src/app/lib/launcher-window.ts';
import { fakePage, preventable } from '#tests/helpers/fake-shell.ts';

describe('the window of the Launcher', () => {
  it('denies its page new windows and everything the page asks the system for', () => {
    const deeds = MutableRef.make<readonly string[]>([]);

    const { page } = fakePage((deed) => {
      MutableRef.update(deeds, Array.append(deed));
    });

    guardPage(page);

    assert.deepStrictEqual(MutableRef.get(deeds), ['new window: deny', 'permission held: false', 'permission given: false']);
  });

  it.each([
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
    const { emit, page } = fakePage(Function.constVoid);
    const navigation = preventable(url);
    const redirect = preventable(url);

    guardPage(page);
    emit('will-frame-navigate', navigation.event);
    emit('will-redirect', redirect.event);

    assert.strictEqual(navigation.isPrevented(), isRefused);
    assert.strictEqual(redirect.isPrevented(), isRefused);
  });

  it('lets its page hold no other page', () => {
    const { emit, page } = fakePage(Function.constVoid);
    const attachment = preventable();

    guardPage(page);
    emit('will-attach-webview', attachment.event);

    assert.isTrue(attachment.isPrevented());
  });

  it('keeps its page away from Node and from Electron', () => {
    assert.nestedPropertyVal(WINDOW_OPTIONS, 'webPreferences.contextIsolation', true);
    assert.nestedPropertyVal(WINDOW_OPTIONS, 'webPreferences.nodeIntegration', false);
    assert.nestedPropertyVal(WINDOW_OPTIONS, 'webPreferences.sandbox', true);
    assert.notNestedProperty(WINDOW_OPTIONS, 'webPreferences.preload');
  });
});
