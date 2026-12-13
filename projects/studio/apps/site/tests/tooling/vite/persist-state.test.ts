import { assert, describe, it } from '@effect/vitest';
import { ConfigProvider, Effect } from 'effect';

import { PERSIST_STATE } from '#tooling/vite/persist-state.ts';

/**
 * Where `vp dev` keeps its local state with the given environment.
 */
const persistStateWith = (environment: { readonly [key: string]: string }) => {
  return PERSIST_STATE.parse(ConfigProvider.fromUnknown(environment));
};

describe('Persisted state of the dev server', () => {
  it.effect('is the folder STUDIO_STATE_FOLDER names', () => {
    return Effect.gen(function* () {
      const state = yield* persistStateWith({
        STUDIO_STATE_FOLDER: '/tmp/studio-site-state-1',
      });

      assert.deepStrictEqual(state, {
        path: '/tmp/studio-site-state-1',
      });
    });
  });

  it.effect("is the Site's own .cloudflare/state when STUDIO_STATE_FOLDER is unset", () => {
    return Effect.gen(function* () {
      const state = yield* persistStateWith({});

      assert.isTrue(state);
    });
  });

  it.effect("is the Site's own .cloudflare/state when STUDIO_STATE_FOLDER is empty, as a variable cleared in a shell is", () => {
    return Effect.gen(function* () {
      const state = yield* persistStateWith({
        STUDIO_STATE_FOLDER: '',
      });

      assert.isTrue(state);
    });
  });
});
