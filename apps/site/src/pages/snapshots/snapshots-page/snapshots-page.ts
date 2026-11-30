import { Command, Component, Head } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { Clipboard } from '@studio/ui/shared/ui/clipboard/clipboard.ts';
import { Effect, Function, Option, Predicate, Struct } from 'effect';

import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { CHOICE_SAVE, saveChoice, SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { SnapshotChoiceRequestSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { leavingTo } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { hasMoreToLoad } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageBody } from '#src/pages/snapshots/snapshots-page/snapshots-page-body.ts';
import { SnapshotsPageHeading } from '#src/pages/snapshots/snapshots-page/snapshots-page-heading.ts';
import { SnapshotsPageLightbox } from '#src/pages/snapshots/snapshots-page/snapshots-page-lightbox.ts';
import { SnapshotsPageMessage, SnapshotsPageModel, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { SnapshotsPageNotice } from '#src/pages/snapshots/snapshots-page/snapshots-page-notice.ts';
import { SNAPSHOTS_PAGE_QUERIES } from '#src/pages/snapshots/snapshots-page/snapshots-page-queries.ts';
import {
  assessmentRunOf,
  bodyProps,
  choiceFailureToast,
  copiedId,
  copyToast,
  favoriteChoiceOf,
  filterWrite,
  IDLE_ASSESSMENT_RUN,
  lightboxProps,
  pageTitle,
  placeOf,
  rejectedToast,
  settledChoice,
  shownAfterReject,
  shownQuery,
} from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { namedSnapshot } from '#src/shared/model/routes/studio-route.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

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
 * Saves what a person chose of a snapshot or of the search, declared as every save of a choice is (`CHOICE_SAVE`), and
 * answers with the page's own message, a failure included: the page shows a failed favorite, rejection or defaults as a
 * toast and a failed rating in its assessment, and offers to undo a rejection once it is saved.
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
  init: Function.constant({
    assessment: IDLE_ASSESSMENT_RUN,
    isTouched: false,
    shown: Option.none(),
  }),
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
    CompletedSaveSnapshotChoice: ($, { choice, failure }) => {
      if (Predicate.isTagged(choice, 'Assessment')) {
        return $.evolve({
          assessment: (assessment) => {
            return {
              ...assessment,
              failure,
              isSaving: false,
            };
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
        SaveSnapshotChoice.make({
          choice: SnapshotChoiceSchema.cases.Rejection.make({
            id,
            isRejected: true,
          }),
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
        assessment: assessmentRunOf(assessment.id),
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
    const query = shownQuery(h.props, model, h.queries);

    return PageShell(h, {
      content: [
        ...SnapshotsPageNotice(h, {
          props: h.props.route.search.snapshot,
        }),
        SnapshotsPageBody(h, {
          props: bodyProps(h.props, h.queries, query),
        }),
        SnapshotsPageLightbox(h, {
          props: lightboxProps(h.props, model, h.queries),
        }),
      ],
      heading: SnapshotsPageHeading(h, {
        props: {
          query,
          route: h.props.route,
        },
      }),
    });
  },
});

/**
 * The Snapshot Finder's page, answering its queries and commands through the Studio RPC client the entry provides: over HTTP in the
 * browser and in process on the server.
 */
export const SnapshotsPage = SnapshotsPageNoDeps.pipe(Component.provide([SearchSnapshots.layer, CopySnapshotId.layer, ListSnapshotFavorites.layer, ListSnapshotRejections.layer, ReadSnapshotPreferences.layer, SaveSnapshotChoice.layer]));
