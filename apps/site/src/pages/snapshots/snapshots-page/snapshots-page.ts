import { Command, Component, Head, Router } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { Clipboard } from '@studio/ui/shared/ui/clipboard/clipboard.ts';
import { Effect, Function, Option, Predicate, Struct, Tuple } from 'effect';

import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { CHOICE_SAVE, pressedRejection, RejectionPressSchema, saveChoice, SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { endedRun, startedRun } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';
import { SnapshotChoiceRequestSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { leavingTo } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { hasMoreToLoad } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageMessage, SnapshotsPageModel, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { SNAPSHOTS_PAGE_QUERIES } from '#src/pages/snapshots/snapshots-page/snapshots-page-queries.ts';
import { SnapshotsPageShell } from '#src/pages/snapshots/snapshots-page/snapshots-page-shell.ts';
import { choiceFailureToast, copiedId, copyToast, favoriteChoiceOf, filterWrite, initialModel, pageTitle, pathChange, placeOf, rejectedToast, settledChoice, shownAfterReject, shownQuery } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { namedSnapshot, StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * Puts a snapshot's ID, exactly as it is, on the clipboard, and answers with whether it worked. It reaches the
 * clipboard through the `Clipboard` service, which the entry provides, so a test answers it with a layer of its own.
 * A refused write is no page failure: it answers `FailedCopySnapshotId`, and the page tells the person to copy by hand.
 */
export class CopySnapshotId extends Command.Service<CopySnapshotId>()('@studio/site/pages/snapshots/snapshots-page/snapshots-page/CopySnapshotId', {
  args: SnapshotChoiceRequestSchema,
  success: SnapshotsPageMessage,
}) {
  /**
   * The command answered by the Studio's clipboard.
   */
  static readonly layer = this.toLayer(
    Clipboard.use((clipboard) => {
      return Effect.succeed(({ id }) => {
        return copiedId(clipboard, id);
      });
    }),
  );
}

/**
 * Reads the time of a press of the reject key or button by the browser's clock (`pressedRejection`), the time the
 * rejection it saves carries, so the Worker keeps the later press of this rejection and the root's undo. Its runs queue
 * per snapshot.
 */
export const ReadRejectionTime = Command.make(
  '@studio/site/pages/snapshots/snapshots-page/snapshots-page/ReadRejectionTime',
  {
    args: RejectionPressSchema.fields,
    group: Tuple.make('id'),
    mode: 'queue',
  },
  (press) => {
    return Effect.map(pressedRejection(press), (pressed) => {
      return SnapshotsPageMessage.CompletedReadRejectionTime(pressed);
    });
  },
);

/**
 * Saves what a person chose of a snapshot or of the search, declared as every save of a choice is (`CHOICE_SAVE`), and
 * answers with the page's own message, a failure included: the page shows a failed favorite, rejection or defaults as a
 * toast and a failed rating in its assessment.
 */
export class SaveSnapshotChoice extends Command.Service<SaveSnapshotChoice>()('@studio/site/pages/snapshots/snapshots-page/snapshots-page/SaveSnapshotChoice', {
  ...CHOICE_SAVE,
  success: SnapshotsPageMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return ({ choice }) => {
        return saveChoice(studioRpcClient, choice).pipe(settledChoice(choice));
      };
    }),
  );
}

/**
 * The Snapshot Finder's page without its query layer, on the search (`/snapshots`) and on the person's favorites
 * (`/snapshots/favorites`): recent photographs from the place its filters name (Germany until a country or a place is
 * chosen), taken in the last five years, from Wikimedia Commons and Openverse, in a gallery that loads its next page as
 * the page scrolls to its end, narrowed by filters that live in the address; while the address names no filter, the
 * filters the person saved as their defaults apply, and the first filter they change writes them all to the address.
 * A changed filter writes the address, and the new filters start a list of their own: the old filters' fetch is
 * interrupted and their results are dropped. Pressing a snapshot opens its lightbox over the gallery, which stays where
 * it is: which snapshot is open is the address's `?snapshot=`, never the Model's. F favorites a snapshot (or takes its
 * favorite back) and R rejects it, from a focused tile or the lightbox; a rejected snapshot leaves the view at once and
 * its toast offers to undo it.
 */
export const SnapshotsPageNoDeps = Html.component({
  message: SnapshotsPageMessage,
  model: SnapshotsPageModel,
  name: 'SnapshotsPage',
  props: SnapshotsPageProps,
  queries: SNAPSHOTS_PAGE_QUERIES,
}).make({
  head: ($) => {
    return [Head.title(pageTitle($.props.route))];
  },
  init: ($) => {
    return initialModel($.props.route);
  },
  subscriptions: ($) => {
    return [
      Router.subscription(StudioRoute, $.props.route, (route) => {
        return SnapshotsPageMessage.ChangedSnapshotsRoute({
          route,
        });
      }),
    ];
  },
  update: {
    ChangedSnapshotFilter: ($, change) => {
      return Option.match(
        filterWrite(
          {
            model: $.model,
            props: $.props,
            results: $.queries,
          },
          change,
        ),
        {
          onNone: Function.constant($.model),
          onSome: (write) => {
            return $.evolve({
              isTouched: true,
            }).run(write);
          },
        },
      );
    },
    ChangedSnapshotsRoute: ($, { route }) => {
      return $.evolve(pathChange($.model, route));
    },
    ClickedSaveDefaults: ($) => {
      return $.run(
        SaveSnapshotChoice.make({
          choice: SnapshotChoiceSchema.cases.Defaults.make(Struct.omit(shownQuery($.props, $.model, $.queries), ['text'])),
        }),
      );
    },
    ClosedSnapshot: ($) => {
      return $.evolve({
        shown: Option.none(),
      });
    },
    CompletedReadRejectionTime: ($, press) => {
      return $.run(
        SaveSnapshotChoice.make({
          choice: SnapshotChoiceSchema.cases.Rejection.make(Struct.omit(press, ['_tag'])),
        }),
      );
    },
    CompletedSaveSnapshotChoice: ($, { choice, failure }) => {
      if (Predicate.isTagged(choice, 'Assessment')) {
        return $.evolve({
          assessments: (runs) => {
            return endedRun(runs, choice.id, failure);
          },
        });
      }

      return Option.match(failure, {
        onNone: () => {
          if (!Predicate.isTagged(choice, 'Rejection') || !choice.isRejected) {
            return $.model;
          }

          return $.send(ToastProvider, rejectedToast(choice.id));
        },
        onSome: (message) => {
          return $.send(ToastProvider, choiceFailureToast(message));
        },
      });
    },
    FailedCopySnapshotId: ($) => {
      return $.send(ToastProvider, copyToast(false));
    },
    OpenedSnapshot: ($, { id }) => {
      return $.evolve({
        shown: Option.some(id),
      }).run(namedSnapshot($.props.route, id));
    },
    RequestedCloseSnapshot: ($) => {
      const { id } = placeOf($.props, $.model, $.queries);

      return $.evolve({
        shown: id,
      }).run(namedSnapshot($.props.route, undefined));
    },
    RequestedCopySnapshotId: ($, { id }) => {
      return $.run(
        CopySnapshotId.make({
          id,
        }),
      );
    },
    RequestedMoreSnapshots: ($) => {
      if (!hasMoreToLoad($.queries.snapshots)) {
        return $.model;
      }

      return $.loadMore('snapshots');
    },
    RequestedNextSnapshot: ($) => {
      return Option.match(placeOf($.props, $.model, $.queries).next, {
        onNone: Function.constant($.model),
        onSome: ({ id }) => {
          return $.evolve({
            shown: Option.some(id),
          }).run(namedSnapshot($.props.route, id));
        },
      });
    },
    RequestedPreviousSnapshot: ($) => {
      return Option.match(placeOf($.props, $.model, $.queries).previous, {
        onNone: Function.constant($.model),
        onSome: ({ id }) => {
          return $.evolve({
            shown: Option.some(id),
          }).run(namedSnapshot($.props.route, id));
        },
      });
    },
    RequestedRejectSnapshot: ($, { id }) => {
      const moved = leavingTo(placeOf($.props, $.model, $.queries), id);

      const rejecting = $.evolve({
        shown: (shown) => {
          return shownAfterReject(shown, moved);
        },
      }).run(
        ReadRejectionTime.make({
          id,
          isRejected: true,
        }),
      );

      return Option.match(moved, {
        onNone: Function.constant(rejecting),
        onSome: (target) => {
          return rejecting.run(namedSnapshot($.props.route, Option.getOrUndefined(target)));
        },
      });
    },
    RequestedSaveAssessmentSnapshot: ($, assessment) => {
      return $.evolve({
        assessments: (runs) => {
          return startedRun(runs, assessment.id);
        },
      }).run(
        SaveSnapshotChoice.make({
          choice: SnapshotChoiceSchema.cases.Assessment.make(Struct.omit(assessment, ['_tag'])),
        }),
      );
    },
    RequestedToggleFavoriteSnapshot: ($, { id }) => {
      return Option.match(favoriteChoiceOf(id, $.props, $.queries), {
        onNone: Function.constant($.model),
        onSome: (choice) => {
          return $.run(
            SaveSnapshotChoice.make({
              choice: SnapshotChoiceSchema.cases.Favorite.make(choice),
            }),
          );
        },
      });
    },
    SucceededCopySnapshotId: ($) => {
      return $.send(ToastProvider, copyToast(true));
    },
  },
  view: (h, model) => {
    return SnapshotsPageShell(h, {
      props: {
        model,
        props: h.props,
        queries: h.queries,
      },
    });
  },
});

/**
 * The Snapshot Finder's page, answering its queries and commands through the Studio RPC client the entry provides: over HTTP in the
 * browser and in process on the server.
 */
export const SnapshotsPage = SnapshotsPageNoDeps.pipe(Component.provide([SearchSnapshots.layer, CopySnapshotId.layer, ListSnapshotFavorites.layer, ListSnapshotRejections.layer, ReadSnapshotPreferences.layer, SaveSnapshotChoice.layer]));
