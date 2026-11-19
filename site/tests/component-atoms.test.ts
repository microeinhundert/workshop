// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { DateTime, Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import { createElement, type Handle } from 'remix/component';
import { render } from 'remix/component/test';
import { expect, vi } from 'vite-plus/test';

import type { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { Gallery } from '@/features/generations/ui/gallery';
import { dehydrateGenerations } from '@/shared/rpc/studio-client';
import { useAtom } from '@/shared/ui/component-atoms';
import { pageRegistry } from '@/shared/ui/page-registry';

import card from '@/features/generations/ui/generation-card.module.css';

/**
 * The counter the probe component shows.
 */
const COUNTER = Atom.make(1).pipe(Atom.keepAlive);

/**
 * A component that shows the counter.
 */
const CounterProbe = (handle: Handle) => {
  const count = useAtom(handle, {
    atom: () => {
      return COUNTER;
    },
    initial: () => {
      return 0;
    },
  });

  return () => {
    return createElement('output', {}, String(count()));
  };
};

/**
 * A gallery page with one finished generation, as the server would load it.
 */
const SEEDED_PAGE: typeof GalleryPageSchema.Type = {
  generations: [{ created: DateTime.makeUnsafe('2026-11-01T10:00:00.000Z'), draft_id: 'draft', prompt: 'A seeded composition', request_id: 'job', resolution: '1k', status: 'Ready', view_url: '/results/draft/job' }],
  next_cursor: null,
};

describe('Component atom binding', () => {
  it.effect('re-renders a component when its atom changes', () => {
    return Effect.gen(function* () {
      const view = render(createElement(CounterProbe, {}));
      yield* Effect.promise(() => {
        return view.act(() => {
          pageRegistry.set(COUNTER, 2);
        });
      });
      expect(view.$('output')?.textContent).toBe('2');
      view.cleanup();
    });
  });

  it.live('renders a seeded query without calling the Worker', () => {
    return Effect.gen(function* () {
      const fetch = vi.spyOn(globalThis, 'fetch');
      const view = render(createElement(Gallery, { cursor: '', hydration: dehydrateGenerations('', SEEDED_PAGE) }));
      yield* Effect.sleep('20 millis');
      expect([view.$(`.${card.prompt}`)?.textContent, fetch.mock.calls.length]).toStrictEqual(['A seeded composition', 0]);
      view.cleanup();
    });
  });
});
