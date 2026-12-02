// @vitest-environment happy-dom

import { Component } from '@effect/ui';
import { HtmlLocator, HtmlPlay, ssr } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, describe, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect, Function, Stream } from 'effect';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { GroupProgress } from '#src/features/generations/client/progress-queries.ts';
import { groupTitle } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { COMPOSITION_COPY } from '#src/features/results/model/group-composition.ts';
import { DeleteGroup, GroupPage, GroupPageNoDeps, RefreshGroup } from '#src/pages/groups/group-page/group-page.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { decodeRef, generationRef } from '#tests/helpers/addresses.ts';
import { requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { fixedCreationClock } from '#tests/helpers/fixed-creation-clock.ts';
import { counts, group } from '#tests/helpers/group-states.ts';
import { finishedGroup } from '#tests/helpers/page-views.ts';
import { settledRuns } from '#tests/helpers/settled-runs.ts';
import { AddressHistory, studioAppAt, studioAppRecording, studioAppWith } from '#tests/helpers/studio-app-at.ts';
import { fixtureClientLayerWith } from '#tests/helpers/studio-client-layer.ts';
import { StudioFixture } from '#tests/helpers/studio-fixture.ts';

/**
 * The group the page addresses.
 */
const ADDRESS = generationRef('draft', 'group');

/**
 * The page's props for the group at the given address, naming no image.
 */
const groupAt = (address: GenerationRef) => {
  return {
    route: StudioRoute.Group({
      params: address,
      search: {},
    }),
  };
};

/**
 * The page's props, addressing {@link ADDRESS}.
 */
const PAGE = groupAt(ADDRESS);

/**
 * The group's page with its saved group answered by the given fetch, its progress by the given stream, by default
 * never, and its commands issued through the Studio RPC client.
 */
const groupPageAnswering = (fetch: Effect.Effect<typeof GroupStateSchema.Type, OperationError>, progress: Stream.Stream<typeof GroupStateSchema.Type> = Stream.never) => {
  return GroupPageNoDeps.pipe(Component.provide([DeleteGroup.layer, RefreshGroup.layer, GroupStatus.toLayer(fetch.pipe(Function.constant, Effect.succeed)), GroupProgress.toLayer(progress.pipe(Function.constant, Effect.succeed))]));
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
 * The test host and Router, with the Studio RPC client the page's children and commands issue through.
 */
const pageLayer = studioAppAt('/groups/draft/group');

/**
 * The test host and Router, with the Studio RPC client calling the fixture Worker over HTTP, whose clock reads a fixed
 * time, so the group it creates is titled by the same day on every run.
 */
const httpPageLayer = studioAppWith(
  '/groups/draft/group-request',
  fixtureClientLayerWith({
    replacements: fixedCreationClock('2026-03-04T10:00:00Z'),
  }),
);

describe('Group page play', () => {
  layer(pageLayer)('in process', (it) => {
    it.effect('titles itself Group and shows the group it loaded', () => {
      return Effect.gen(function* () {
        const play = yield* HtmlPlay.make(groupPageAnswering(Effect.succeed(finishedGroup(ADDRESS))), PAGE);

        yield* play.expect(heading('Nov 18, 2026')).toExist();
        assert.strictEqual(play.root.head().title, 'Group');
      });
    });

    it.effect('deletes the group once the user confirms it in its dialog, after which its address shows the group deleted', () => {
      return Effect.gen(function* () {
        const address = yield* requestedGroup(2);

        const play = yield* HtmlPlay.make(GroupPage, groupAt(address));

        yield* play.expect(heading('Jan 1, 1970')).toExist();

        yield* play.click(button('Delete group'));
        yield* play.click(inDeleteDialog('Delete group'));

        yield* play.expect(DELETE_DIALOG).toBeAbsent();

        const reloaded = yield* ssr(GroupPage, groupAt(address));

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

  layer(studioAppRecording('/groups/draft/group'))('address', (it) => {
    it.effect('writes the image the user opens into its address', () => {
      return Effect.gen(function* () {
        const play = yield* HtmlPlay.make(groupPageAnswering(Effect.succeed(finishedGroup(ADDRESS))), PAGE);

        yield* play.click(button('Open Image 1'));
        yield* settledRuns(play.root.pending);

        const addressHistory = yield* AddressHistory;

        assert.deepStrictEqual(addressHistory.entries(), ['/groups/draft/group?image=draft-member']);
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
  })('over HTTP', (it) => {
    it.effect('adds the images the user confirms to the group and shows the group with them', () => {
      return Effect.gen(function* () {
        const studioFixture = yield* StudioFixture;
        const { ref } = yield* studioFixture.prepared;

        const created = {
          draftId: ref.draftId,
          requestId: 'group-request',
        };

        yield* studioFixture.tool('compose_generate_group', {
          ...created,
          count: 1,
        });
        const address = yield* decodeRef(created);

        const play = yield* HtmlPlay.make(GroupPage, groupAt(address));

        yield* play.expect(heading('Mar 4, 2026')).toExist();
        yield* play.expect(Locator.attr('id', 'group-summary')).toHaveText('1 image · 0 ready · 2k resolution');

        yield* play.click(button('Add images'));
        yield* play.click(button('Submit 1 paid image'));
        yield* settledRuns(play.root.pending);

        yield* play.expect(Locator.attr('id', 'group-summary')).toHaveText('2 images · 0 ready · 2k resolution');
      });
    });
  });
});
