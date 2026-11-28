// @vitest-environment happy-dom
import { Component } from '@effect/ui';
import { HtmlLocator, HtmlPlay, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Effect, Layer, Stream } from 'effect';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { GroupProgress } from '#src/features/generations/client/progress-queries.ts';
import { groupTitle } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { COMPOSITION_COPY } from '#src/features/results/model/group-composition.ts';
import { DeleteGroup, GroupPage, GroupPageNoDeps, RefreshGroup } from '#src/features/results/ui/group-page/group-page.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { decodeRef, generationRef } from '#tests/helpers/addresses.ts';
import { requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { counts, group } from '#tests/helpers/group-states.ts';
import { finishedGroup } from '#tests/helpers/page-views.ts';
import { settledRuns } from '#tests/helpers/settled-runs.ts';
import { fixtureClientLayer, studioClientLayer } from '#tests/helpers/studio-client-layer.ts';
import { StudioFixture } from '#tests/helpers/studio-fixture.ts';

/**
 * The group the page addresses.
 */
const ADDRESS = generationRef('draft', 'group');

/**
 * The page's props, addressing {@link ADDRESS}.
 */
const PAGE = {
  address: ADDRESS,
};

/**
 * The group's page with its saved group answered by the given fetch, its progress by the given stream, by default
 * never, and its commands issued through the Studio RPC client.
 */
const groupPageAnswering = (fetch: Effect.Effect<typeof GroupStateSchema.Type, OperationError>, progress: Stream.Stream<typeof GroupStateSchema.Type> = Stream.never) => {
  return GroupPageNoDeps.pipe(
    Component.provide([
      DeleteGroup.layer,
      RefreshGroup.layer,
      GroupStatus.toLayer(
        Effect.succeed(() => {
          return fetch;
        }),
      ),
      GroupProgress.toLayer(
        Effect.succeed(() => {
          return progress;
        }),
      ),
    ]),
  );
};

/**
 * The heading of the given name.
 */
const heading = (name: string) => {
  return HtmlLocator.role('heading', {
    name,
  });
};

/**
 * The control of the given name.
 */
const button = (name: string) => {
  return HtmlLocator.role('button', {
    name,
  });
};

/**
 * The delete dialog of the group.
 */
const DELETE_DIALOG = HtmlLocator.role('alertdialog');

/**
 * The control of the given name in the delete dialog.
 */
const inDeleteDialog = (name: string) => {
  return Locator.inside(DELETE_DIALOG, button(name));
};

/**
 * The test host, with the Studio RPC client the page's children and commands issue through.
 */
const pageLayer = studioClientLayer.pipe(Layer.provideMerge(TestHost.layer()));

/**
 * The test host, with the Studio RPC client calling the fixture Worker over HTTP.
 */
const httpPageLayer = fixtureClientLayer.pipe(Layer.provideMerge(TestHost.layer()));

layer(pageLayer)('Group page', (it) => {
  it.effect('titles itself Group and shows the group it loaded', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(groupPageAnswering(Effect.succeed(finishedGroup(ADDRESS))), PAGE);

      yield* play.expect(heading('1 image')).toExist();
      assert.strictEqual(play.root.head().title, 'Group');
    });
  });

  it.effect('deletes the group once the user confirms it in its dialog, after which its address shows the group deleted', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(2);

      const play = yield* HtmlPlay.make(GroupPage, {
        address,
      });

      yield* play.expect(heading('2 images')).toExist();

      yield* play.click(button('Delete group'));
      yield* play.click(inDeleteDialog('Delete group'));

      yield* play.expect(DELETE_DIALOG).toBeAbsent();

      const reloaded = yield* ssr(GroupPage, {
        address,
      });

      assert.strictEqual(reloaded.container.querySelector('[role="alert"]')?.textContent, 'Generation deleted');
    });
  });

  it.effect('renders the details of the composition loading on the server, for the browser to fetch', () => {
    return Effect.gen(function* () {
      const rendered = yield* ssr(groupPageAnswering(Effect.succeed(finishedGroup(ADDRESS))), PAGE);

      assert.include(rendered.html, `id="group-composition-notice">${COMPOSITION_COPY.loading}<`);
    });
  });

  it.effect('renders a generating group from its saved state on the server, its progress followed in the browser', () => {
    return Effect.gen(function* () {
      const saved = group({
        count: 3,
        polling: {
          continuePolling: true,
        },
      });

      const progressed = group({
        count: 5,
      });

      const rendered = yield* ssr(groupPageAnswering(Effect.succeed(saved), Stream.make(progressed)), PAGE);

      assert.include(rendered.html, groupTitle(saved));
    });
  });

  it.effect('passes every accessibility check, loading, loaded, empty and failed', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(groupPageAnswering(Effect.never), PAGE);
      const loaded = yield* ssr(groupPageAnswering(Effect.succeed(finishedGroup(ADDRESS))), PAGE);

      const empty = yield* ssr(
        groupPageAnswering(
          Effect.succeed(
            group({
              count: 0,
              counts: counts({}),
            }),
          ),
        ),
        PAGE,
      );

      const failed = yield* ssr(
        groupPageAnswering(
          Effect.fail(
            OperationError.make({
              message: 'Studio could not load the group',
            }),
          ),
        ),
        PAGE,
      );

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container)), ...(yield* accessibilityViolations(empty.container)), ...(yield* accessibilityViolations(failed.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});

/*
 * The addition submits over the Worker's HTTP endpoint here, as it does in the browser, whose handler's Promise-based
 * image work can outlast the macrotasks `TestHost.settle` grants, so the test settles until the command has answered
 * (`settledRuns`) before it checks the page.
 */
layer(httpPageLayer, {
  buildPerTest: true,
})('Group page over HTTP', (it) => {
  it.effect('adds the images the user confirms to the group and shows the group with them', () => {
    return Effect.gen(function* () {
      const fixture = yield* StudioFixture;
      const { ref } = yield* fixture.prepared;

      const created = {
        draftId: ref.draftId,
        requestId: 'group-request',
      };

      yield* fixture.tool('compose_generate_group', {
        ...created,
        count: 1,
      });
      const address = yield* decodeRef(created);

      const play = yield* HtmlPlay.make(GroupPage, {
        address,
      });

      yield* play.expect(heading('1 image')).toExist();

      yield* play.click(button('Add images'));
      yield* play.click(button('Submit 1 paid image'));
      yield* settledRuns(play.root.pending);

      yield* play.expect(heading('2 images')).toExist();
    });
  });
});
