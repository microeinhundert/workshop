// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { Array, DateTime, Effect, MutableRef, Option } from 'effect';
import { Atom } from 'effect/reactivity';
import { createElement, type Handle } from 'remix/component';
import { renderToString } from 'remix/component/server';
import { render } from 'remix/component/test';

import type { GalleryPageSchema } from '#src/features/generations/model/gallery-views.ts';
import { Gallery } from '#src/features/generations/ui/gallery.tsx';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';
import { galleryQuery } from '#src/shared/rpc/studio-queries.ts';
import { useAtom, useState } from '#src/shared/ui/component-atoms.ts';
import { onEvent } from '#src/shared/ui/component-programs.ts';
import { pageRegistry } from '#src/shared/ui/page-registry.ts';
import { type ComponentView, quiet, renderScoped, settled } from '#tests/helpers/component-views.ts';
import { stubStudioWorker } from '#tests/helpers/worker-rpc-stub.ts';

import card from '#src/features/generations/ui/generation-card.module.css';

/**
 * The Worker behind the gallery's Studio RPCs.
 */
const WORKER = stubStudioWorker();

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
 * Atoms a probe can select by name.
 */
const NAMED = { first: Atom.make('first').pipe(Atom.keepAlive), second: Atom.make('second').pipe(Atom.keepAlive) };

/**
 * Props of {@link SelectingProbe}: the name of the atom it shows.
 */
interface SelectingProbeProps {
  readonly name: keyof typeof NAMED;
}

/**
 * A component that shows the atom its props name.
 */
const SelectingProbe = (handle: Handle<SelectingProbeProps>) => {
  const value = useAtom(handle, {
    atom: (props) => {
      return NAMED[props.name];
    },
    initial: () => {
      return 'initial';
    },
  });

  return () => {
    return createElement('output', {}, value());
  };
};

/**
 * Whether the tracked atom is currently mounted in the page registry.
 */
const MOUNTED = MutableRef.make(false);

/**
 * An atom that records in {@link MOUNTED} whether anything subscribes to it.
 */
const TRACKED = Atom.make((get) => {
  MutableRef.set(MOUNTED, true);
  get.addFinalizer(() => {
    MutableRef.set(MOUNTED, false);
  });

  return 'tracked';
});

/**
 * A component that subscribes to the tracked atom.
 */
const TrackingProbe = (handle: Handle) => {
  const value = useAtom(handle, {
    atom: () => {
      return TRACKED;
    },
    initial: () => {
      return '';
    },
  });

  return () => {
    return createElement('output', {}, value());
  };
};

/**
 * A component with its own click count, which its button increments.
 */
const StateProbe = (handle: Handle) => {
  const { atom, read } = useState(handle, 0);

  const click = onEvent(handle, 'click', () => {
    return Atom.update(atom, (count) => {
      return count + 1;
    });
  });

  return () => {
    return createElement('button', { mix: click, type: 'button' }, String(read()));
  };
};

/**
 * A gallery page with one finished generation, as the server would load it.
 */
const SEEDED_PAGE: typeof GalleryPageSchema.Type = {
  generations: [
    {
      created: DateTime.makeUnsafe('2026-11-01T10:00:00.000Z'),
      draftId: IdentifierSchema.make('draft'),
      input: { prompt: 'A seeded composition' },
      requestId: IdentifierSchema.make('job'),
      resolution: '1k',
      status: 'Ready',
      viewUrl: '/results/draft/job',
    },
  ],
  nextCursor: Option.none(),
};

/**
 * Applies a change to the page inside `act`, so the component has re-rendered when it completes.
 */
const act = (view: ComponentView, change: () => void) => {
  return Effect.promise(() => {
    return view.act(change);
  });
};

describe('Component atoms', () => {
  it.effect('re-renders a component when its atom changes', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(createElement(CounterProbe, {}));

      yield* act(view, () => {
        pageRegistry.set(COUNTER, 2);
      });

      assert.strictEqual(view.$('output')?.textContent, '2');
    });
  });

  it.effect('renders the initial value on the server, before any subscription', () => {
    return Effect.gen(function* () {
      const html = yield* Effect.promise(() => {
        return renderToString(createElement(SelectingProbe, { name: 'first' }));
      });

      assert.strictEqual(html, '<output>initial</output>');
    });
  });

  it.effect('switches to the atom new props select', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(createElement(SelectingProbe, { name: 'first' }));

      yield* act(view, () => {
        view.root.render(createElement(SelectingProbe, { name: 'second' }));
      });

      assert.strictEqual(view.$('output')?.textContent, 'second');
    });
  });

  it.live('ends its subscription when the component is removed', () => {
    return Effect.gen(function* () {
      const view = render(createElement(TrackingProbe, {}));
      const mounted = MutableRef.get(MOUNTED);

      view.cleanup();
      yield* settled(() => {
        return !MutableRef.get(MOUNTED);
      });

      assert.isTrue(mounted);
      assert.isFalse(MutableRef.get(MOUNTED));
    });
  });

  it.effect('re-renders a component when its own state changes', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(createElement(StateProbe, {}));

      yield* act(view, () => {
        view.$('button')?.click();
      });

      assert.strictEqual(view.$('button')?.textContent, '1');
    });
  });

  it.live('renders a seeded query without calling the Worker', () => {
    return Effect.gen(function* () {
      WORKER.serve({});
      const view = yield* renderScoped(createElement(Gallery, { hydration: galleryQuery.seed({}, SEEDED_PAGE), position: {} }));

      yield* settled(() => {
        return view.$(`.${card.prompt}`) !== null;
      });
      yield* quiet(() => {
        return Array.isReadonlyArrayNonEmpty(WORKER.called());
      });

      assert.strictEqual(view.$(`.${card.prompt}`)?.textContent, 'A seeded composition');
      assert.deepStrictEqual(WORKER.called(), []);
    });
  });
});
