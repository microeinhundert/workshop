// @vitest-environment happy-dom

import { HtmlLocator } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { dialogScene } from '#src/features/views/lib/dialog-scene.ts';

describe('Dialog scene', () => {
  it.effect('draws a view on the parts of an open dialog, past its starting style', () => {
    return Effect.gen(function* () {
      const scene = yield* dialogScene((h, dialog) => {
        return h.div.children(dialog.title(h.h2).children('Settings'), dialog.close(h.button).children('Done'));
      });

      scene
        .expect(
          HtmlLocator.role('heading', {
            name: 'Settings',
          }),
        )
        .toExist()
        .expect(
          HtmlLocator.role('button', {
            name: 'Done',
          }),
        )
        .toExist();
    });
  });
});
