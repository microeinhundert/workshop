// @vitest-environment happy-dom

import { Html } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Array, Effect, Schema } from 'effect';

import { StudioDock } from '#src/app/ui/studio-dock/studio-dock.ts';

/**
 * The dock pages a test marks as current.
 */
const DockPageSchema = Schema.Literals(['connection', 'groups', 'library', 'snapshots']);

/**
 * The page the dock marks as current.
 */
const DockModel = Schema.Struct({
  active: DockPageSchema,
});

/**
 * A component that renders the dock with the page its initial props name marked as current.
 */
const DockHost = Html.component({
  message: Schema.Never,
  model: DockModel,
  name: 'DockHost',
  props: Schema.Struct({
    initialActive: DockPageSchema,
  }),
}).make({
  init: ($) => {
    return {
      active: $.props.initialActive,
    };
  },
  update: ($) => {
    return $.model;
  },
  view: (h, model) => {
    return h.div(
      ...StudioDock(h, {
        props: model,
      }),
    );
  },
});

/**
 * Renders the dock on the server with the given page current and hydrates it; succeeds with the hydrated container.
 */
const renderedDock = Effect.fn('renderedDock')(function* (active: typeof DockPageSchema.Type) {
  const { container } = yield* ssr(DockHost, {
    initialActive: active,
  });

  return container;
});

/**
 * The address of every link of the dock matching a selector.
 */
const linksOf = (container: ParentNode, selector: string) => {
  return Array.map(Array.fromIterable(container.querySelectorAll(`nav[aria-label="Studio"] ${selector}`)), (link) => {
    return link.getAttribute('href');
  });
};

layer(TestHost.layer())('Studio dock view', (it) => {
  it.effect('links to the library, the groups, the snapshots and the connection', () => {
    return Effect.gen(function* () {
      const dock = yield* renderedDock('library');

      assert.deepStrictEqual(linksOf(dock, 'a'), ['/library', '/groups', '/snapshots', '/connect']);
    });
  });

  it.effect('marks the current page', () => {
    return Effect.gen(function* () {
      const current = yield* Effect.forEach(
        DockPageSchema.literals,
        (active) => {
          return Effect.map(renderedDock(active), (dock) => {
            return linksOf(dock, 'a[aria-current="page"]');
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(current, [['/connect'], ['/groups'], ['/library'], ['/snapshots']]);
    });
  });

  it.effect('lays a blur strongest at the bottom beneath the navigation', () => {
    return Effect.gen(function* () {
      const dock = yield* renderedDock('groups');

      assert.strictEqual(dock.querySelector<HTMLElement>('[aria-hidden="true"]')?.dataset.edge, 'bottom');
      assert.strictEqual(dock.querySelector('a[aria-label="Connection"] svg')?.getAttribute('aria-hidden'), 'true');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const dock = yield* renderedDock('groups');

      const violations = yield* accessibilityViolations(dock);

      assert.deepStrictEqual(violations, []);
    });
  });
});
