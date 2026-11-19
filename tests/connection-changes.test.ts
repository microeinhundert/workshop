import { layer } from '@effect/vitest';
import { Effect } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';
import { expect, vi } from 'vite-plus/test';

import { type ConnectionView, INVALID_KEY_NOTICE } from '@/features/connections/model/connection-display';
import { connectKey } from '@/features/connections/ui/connection-changes';

/**
 * A page without a saved key.
 */
const DISCONNECTED: ConnectionView = { busy: false, connected: false, failed: false, message: '' };

layer(AtomRegistry.layer, { buildPerTest: true })('Connecting a key', (it) => {
  it.effect('rejects a form without a key on the page without calling the Worker', () => {
    return Effect.gen(function* () {
      const fetch = vi.spyOn(globalThis, 'fetch');
      const view = Atom.make(DISCONNECTED).pipe(Atom.keepAlive);
      yield* connectKey(view, new FormData());
      const shown = yield* Atom.get(view);
      expect([shown, fetch.mock.calls.length]).toStrictEqual([{ ...DISCONNECTED, failed: true, message: INVALID_KEY_NOTICE }, 0]);
    });
  });
});
