// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { renderForTest } from '@studio/test-kit/component-views.ts';
import { Array } from 'effect';
import { createElement } from 'remix/component';
import type { RenderResult } from 'remix/component/test';

import { type ActivePage, StudioDock } from '#src/shared/ui/studio-dock/studio-dock.tsx';

/**
 * Every page the dock can mark as current.
 */
const PAGES: readonly ActivePage[] = ['library', 'groups', 'connection'];

/**
 * Renders the dock with the given page current, removed when the test finishes.
 */
const renderDock = (active: ActivePage) => {
  const view = renderForTest(
    createElement(StudioDock, {
      active,
    }),
  );

  return view;
};

/**
 * The address of every link of the dock matching a selector.
 */
const linksOf = (view: RenderResult, selector: string) => {
  return Array.map(Array.fromIterable(view.$$(`nav[aria-label="Studio"] ${selector}`)), (link) => {
    return link.getAttribute('href');
  });
};

describe('Studio dock', () => {
  it('links to the library, the groups and the connection', () => {
    assert.deepStrictEqual(linksOf(renderDock('library'), 'a'), ['/library', '/groups', '/connect']);
  });

  it('marks the current page', () => {
    assert.deepStrictEqual(
      Array.map(PAGES, (active) => {
        return linksOf(renderDock(active), 'a[aria-current="page"]');
      }),
      [['/library'], ['/groups'], ['/connect']],
    );
  });
});
