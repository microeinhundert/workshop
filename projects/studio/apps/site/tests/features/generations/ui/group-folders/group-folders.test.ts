// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Placeholder } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedSendingView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Data, Effect, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { EMPTY_GROUPS_COPY } from '#src/features/generations/model/group-folders.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { GroupFolders, GroupFoldersCount, type GroupFoldersProps, groupFoldersProps } from '#src/features/generations/ui/group-folders/group-folders.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { groupCard } from '#tests/helpers/listing-cards.ts';

import folder from '#src/features/generations/ui/group-folder/group-folder.module.css';

/**
 * A page of two groups, the second still generating.
 */
const TWO_GROUPS: ListingPage = {
  generations: [groupCard('first'), groupCard('second', 2)],
  nextCursor: Option.none(),
  previousCursor: Option.none(),
};

/**
 * A page that lists no group.
 */
const NO_GROUPS: ListingPage = {
  generations: [],
  nextCursor: Option.none(),
  previousCursor: Option.none(),
};

/**
 * The listing's props while the query fetches another page and still holds `TWO_GROUPS`.
 */
const WAITING = groupFoldersProps(
  AsyncResult.success(TWO_GROUPS, {
    waiting: true,
  }),
  {
    enter: 'none',
    start: {},
    zone: Option.none(),
  },
);

/**
 * The constructors and matcher of the listing's props.
 */
const GROUP_FOLDERS = Data.taggedEnum<GroupFoldersProps>();

/**
 * Renders the listing and its count for `props`; succeeds with the page they draw.
 */
const renderedListing = (props: GroupFoldersProps) => {
  return renderedSendingView((h, sent) => {
    return h.main.children(
      h.p.children(
        ...GroupFoldersCount(h, {
          props,
        }),
      ),
      ...GroupFolders(h, {
        onRetry: sent('retry'),
        props,
      }),
    );
  });
};

layer(TestHost.layer())('Group folders', (it) => {
  it('stands in a page of three groups while the listing loads', () => {
    const props = groupFoldersProps(AsyncResult.initial(true), {
      enter: 'none',
      start: {},
      zone: Option.none(),
    });

    assert.isTrue(GROUP_FOLDERS.$is('Listed')(props) && Placeholder.isPlaceholder(props.shown));
  });

  it('shows the failure only while the listing never held a page', () => {
    const failed = groupFoldersProps(
      AsyncResult.fail(
        OperationError.make({
          message: 'Studio could not list the groups',
        }),
      ),
      {
        enter: 'none',
        start: {},
        zone: Option.none(),
      },
    );

    assert.deepStrictEqual(
      failed,
      GROUP_FOLDERS.Failed({
        message: 'Studio could not list the groups',
      }),
    );
  });

  it('shows the empty state for a loaded page without groups, a group that joins it entering as asked', () => {
    const props = groupFoldersProps(AsyncResult.success(NO_GROUPS), {
      enter: 'rise',
      start: {},
      zone: Option.none(),
    });

    assert.deepStrictEqual(
      props,
      GROUP_FOLDERS.Empty({
        copy: EMPTY_GROUPS_COPY,
        enter: 'rise',
        page: NO_GROUPS,
        start: {},
      }),
    );
  });

  it.effect('draws one folder per loaded group under the groups count', () => {
    return Effect.gen(function* () {
      const view = yield* renderedListing(
        groupFoldersProps(AsyncResult.success(TWO_GROUPS), {
          enter: 'none',
          start: {},
          zone: Option.none(),
        }),
      );

      assert.strictEqual(view.querySelector('main > p')?.textContent, '2 groups');
      assert.deepStrictEqual(
        Array.from(view.querySelectorAll(`.${folder.folder}`), (shown) => {
          return shown.getAttribute('href');
        }),
        ['/groups/draft/first', '/groups/draft/second'],
      );
    });
  });

  it.effect('draws three inert stand-in folders and a shimmering count while the listing loads', () => {
    return Effect.gen(function* () {
      const view = yield* renderedListing(
        groupFoldersProps(AsyncResult.initial(true), {
          enter: 'none',
          start: {},
          zone: Option.none(),
        }),
      );

      assert.strictEqual(view.querySelectorAll(`[inert] .${folder.folder}:not([href])`).length, 3);
      assert.isNotNull(view.querySelector('main > p > [data-placeholder]'));
    });
  });

  it.effect('keeps the page it held busy but live, unannounced, while the query fetches it again or another, as after "Older"', () => {
    return Effect.gen(function* () {
      const waiting = yield* renderedListing(WAITING);

      const loaded = yield* renderedListing(
        groupFoldersProps(AsyncResult.success(TWO_GROUPS), {
          enter: 'none',
          start: {},
          zone: Option.none(),
        }),
      );

      assert.strictEqual(waiting.querySelector('main > p')?.textContent, '2 groups');
      assert.strictEqual(waiting.querySelectorAll(`[aria-busy="true"] .${folder.folder}[href]`).length, 2);
      assert.isNull(waiting.querySelector('[inert]'));
      assert.strictEqual(waiting.querySelector('[aria-busy="true"] output')?.textContent, '');
      assert.isNull(loaded.querySelector('[aria-busy], [inert]'));
    });
  });

  it.effect('passes every accessibility check, loading, loaded, waiting and empty', () => {
    return Effect.gen(function* () {
      const loading = yield* renderedListing(
        groupFoldersProps(AsyncResult.initial(true), {
          enter: 'none',
          start: {},
          zone: Option.none(),
        }),
      );

      const loaded = yield* renderedListing(
        groupFoldersProps(AsyncResult.success(TWO_GROUPS), {
          enter: 'none',
          start: {},
          zone: Option.none(),
        }),
      );

      const waiting = yield* renderedListing(WAITING);

      const empty = yield* renderedListing(
        groupFoldersProps(AsyncResult.success(NO_GROUPS), {
          enter: 'none',
          start: {},
          zone: Option.none(),
        }),
      );

      const violations = [...(yield* accessibilityViolations(loading)), ...(yield* accessibilityViolations(loaded)), ...(yield* accessibilityViolations(waiting)), ...(yield* accessibilityViolations(empty))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
