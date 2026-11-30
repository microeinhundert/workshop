// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { GroupsIcon } from '@studio/icons/shared/ui/groups.ts';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@studio/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { EMPTY_GROUPS_COPY } from '#src/features/generations/model/group-folders.ts';
import { ListingEmptyState } from '#src/shared/ui/listing-empty-state/listing-empty-state.ts';

import styles from '#src/shared/ui/listing-empty-state/listing-empty-state.module.css';

/**
 * The empty groups listing, pointing to the library.
 */
const renderedEmptyState = () => {
  return renderedView((h) => {
    return h.main.children(
      ListingEmptyState(h, {
        action: [h.a.attr('href', '/library').children('Open library')],
        icon: [GroupsIcon(h)],
        props: EMPTY_GROUPS_COPY,
      }),
    );
  });
};

/**
 * The text of the element `selector` finds in `root`, if any.
 */
const textIn = (root: ParentNode, selector: string) => {
  return root.querySelector(selector)?.textContent;
};

layer(TestHost.layer())('Listing empty state', (it) => {
  it.effect('says why the listing is empty, under its icon over the ghost tiles, and offers the way on', () => {
    return Effect.gen(function* () {
      const view = yield* renderedEmptyState();

      assert.deepStrictEqual(
        [textIn(view, '#empty-state h2'), textIn(view, `#empty-state .${styles.text}`), textIn(view, `#empty-state .${styles.note}`), view.querySelector('#empty-state a')?.getAttribute('href')],
        [EMPTY_GROUPS_COPY.title, EMPTY_GROUPS_COPY.text, EMPTY_GROUPS_COPY.note, '/library'],
      );
      assert.strictEqual(view.querySelectorAll(`#empty-state .${styles.ghost}`).length, 9);
      assert.isNotNull(view.querySelector(`#empty-state .${styles.art} svg`));
    });
  });

  it.effect('makes room for the page’s heading only while it stands alone, and takes its content’s height below other content', () => {
    return Effect.gen(function* () {
      const alone = yield* renderedEmptyState();

      const below = yield* renderedView((h) => {
        return h.main.children(
          ListingEmptyState(h, {
            icon: [GroupsIcon(h)],
            props: {
              ...EMPTY_GROUPS_COPY,
              isBelowContent: true,
            },
          }),
        );
      });

      assert.isNull(alone.querySelector(`#empty-state.${styles.below}`));
      assert.isNotNull(below.querySelector(`#empty-state.${styles.below}`));
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedEmptyState();

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
