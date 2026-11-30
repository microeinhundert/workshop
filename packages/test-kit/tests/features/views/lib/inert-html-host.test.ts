// @vitest-environment happy-dom

import { Html } from '@effect/ui/html';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { inertHtmlHost } from '#src/features/views/lib/inert-html-host.ts';

layer(inertHtmlHost)('Inert Html.Host', (it) => {
  it.effect('lets a Command focus, blur, scroll, select, measure, submit and show a picker without a browser', () => {
    return Effect.gen(function* () {
      const host = yield* Html.Host;
      const element = document.createElement('input');

      host.focus(element, {});
      host.blur(element);
      host.scrollIntoView(element, {});
      host.select(element);

      assert.notStrictEqual(document.activeElement, element);
      assert.strictEqual(host.measure(element).width, 0);
      assert.isFalse(host.requestSubmit(element));
      assert.isFalse(host.showPicker(element));
    });
  });
});
