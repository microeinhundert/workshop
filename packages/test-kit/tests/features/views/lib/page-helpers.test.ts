// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { capturesOf } from '#src/features/views/lib/html-captures.ts';
import { startedDialog } from '#src/features/views/lib/kit-dialogs.ts';
import { placedServerMarkup } from '#src/features/views/lib/server-markup.ts';

/**
 * The fields of the started dialog a Scene relies on.
 */
const StartedSchema = Schema.Struct({
  mounted: Schema.Boolean,
  openMethod: Schema.String,
  started: Schema.Boolean,
});

describe('Page helpers', () => {
  describe('HTML captures', () => {
    it('collects the first group of every match on a page', () => {
      assert.deepStrictEqual(capturesOf('<a href="/one"></a><a href="/two"></a>', /href="([^"]+)"/gu), ['/one', '/two']);
    });
  });

  describe('Server markup', () => {
    it.effect('places the markup in the document for the scope and removes it after', () => {
      return Effect.gen(function* () {
        const element = yield* placedServerMarkup('<p id="placed">Server</p>').pipe(Effect.scoped);

        const placed = yield* Effect.scoped(
          Effect.map(placedServerMarkup('<p id="kept">Server</p>'), () => {
            return document.querySelector('#kept')?.textContent;
          }),
        );

        assert.strictEqual(element.querySelector('#placed')?.textContent, 'Server');
        assert.isFalse(element.isConnected);
        assert.strictEqual(placed, 'Server');
      });
    });
  });

  describe('Kit dialogs', () => {
    it.effect('decodes the model of a dialog opened by the mouse past its start', () => {
      return Effect.gen(function* () {
        const model = yield* startedDialog;
        const started = yield* Schema.decodeUnknownEffect(StartedSchema)(model);

        assert.deepStrictEqual(started, {
          mounted: true,
          openMethod: 'mouse',
          started: true,
        });
      });
    });
  });
});
