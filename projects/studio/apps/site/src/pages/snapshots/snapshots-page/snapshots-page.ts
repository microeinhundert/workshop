import { Component, Head } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { Function, Option, Predicate, Struct } from 'effect';

import { type SnapshotChoice, SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { choiceToast, copyToast, loadFailureToast } from '#src/features/snapshots/client/snapshot-choice-toasts.ts';
import { endedDeletion, isDeletionInFlight, startedDeletion } from '#src/features/snapshots/client/snapshot-collection-deletion.ts';
import { endedRun, startedRun } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';
import { leavingTo, shownAfterReject } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { hasMoreToLoad } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { CopySnapshotId, ReadRejectionTime, RetrySnapshotList, SaveSnapshotChoice } from '#src/pages/snapshots/snapshots-page/snapshots-page-commands.ts';
import { SnapshotsPageMessage, SnapshotsPageModel, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { retryOf, SNAPSHOTS_PAGE_QUERIES, SNAPSHOTS_PAGE_QUERY_LAYERS, snapshotsPathChange } from '#src/pages/snapshots/snapshots-page/snapshots-page-queries.ts';
import { SnapshotsPageShell } from '#src/pages/snapshots/snapshots-page/snapshots-page-shell.ts';
import {
  deletedShownCollection,
  failedAfterLoad,
  favoriteChoiceOf,
  filterWrite,
  initialModel,
  madeCollectionId,
  movedAfterLoad,
  pageTitle,
  pathChange,
  placeOf,
  restoredSnapshotsPageModel,
  shownQuery,
} from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { leftCollection, namedSnapshot } from '#src/shared/model/routes/studio-route.ts';

/**
 * The save of a choice, which every handler that saves one runs.
 */
const saving = (choice: SnapshotChoice) => {
  return SaveSnapshotChoice.make({
    choice,
  });
};

/**
 * The Snapshot Finder's page without its query layer, on the search (`/snapshots`), on the person's favorites
 * (`/snapshots/favorites`), on their collections (`/snapshots/collections`) and on one collection's snapshots
 * (`/snapshots/collections/:collectionId`), which list their snapshots in the search's gallery and lightbox. The search
 * shows recent photographs from the place its filters name (Germany until a country or a place is chosen), taken in the
 * last five years, from Wikimedia Commons and Openverse, in a gallery that loads its next page as the page scrolls to
 * its end, narrowed by filters that live in the address; while the address names no filter, the filters the person
 * saved as their defaults apply, and the first filter they change writes them all to the address. A changed filter
 * writes the address, and the new filters start a list of their own: the old filters' fetch is interrupted and their
 * results are dropped. Pressing a snapshot opens its lightbox over the gallery, which stays where it is: which snapshot
 * is open is the address's `?snapshot=`, never the Model's. F favorites a snapshot (or takes its favorite back) and R
 * rejects it, from a focused tile or the lightbox; a rejected snapshot leaves the view at once and its toast offers to
 * undo it. The lightbox lists the collections, each a button that puts the snapshot in it or takes it out, and keeps
 * the snapshot a save took off the list (`card`), so the person can put it back. Every save of a choice, of a
 * collection included, is the one `SaveSnapshotChoice` command.
 */
export const SnapshotsPageNoDeps = Html.component({
  message: SnapshotsPageMessage,
  model: SnapshotsPageModel,
  name: 'SnapshotsPage',
  props: SnapshotsPageProps,
  queries: SNAPSHOTS_PAGE_QUERIES,
  restore: restoredSnapshotsPageModel,
}).make({
  head: ($) => {
    return [Head.title(pageTitle($.props.route))];
  },
  init: initialModel,
  subscriptions: ($) => {
    return [snapshotsPathChange($.props.route)];
  },
  update: {
    ChangedSnapshotsPath: ($, { path }) => {
      return $.evolve(pathChange($.model, path));
    },
    ClosedSnapshot: ($) => {
      return $.evolve({
        card: Option.none(),
        shown: Option.none(),
      });
    },
    CompletedReadRejectionTime: ($, press) => {
      return $.run(saving(SnapshotChoiceSchema.cases.Rejection.make(Struct.omit(press, ['_tag']))));
    },
    CompletedSaveSnapshotChoice: ($, { choice, failure }) => {
      if (Predicate.isTagged(choice, 'Assessment')) {
        return $.evolve({
          assessments: (runs) => {
            return endedRun(runs, choice.id, failure);
          },
        });
      }

      const released = $.evolve({
        deleting: (deleting) => {
          return endedDeletion(deleting, choice);
        },
      });

      if (deletedShownCollection($.props, choice, failure)) {
        return released.run(leftCollection());
      }

      if (Option.isSome(madeCollectionId(choice, failure))) {
        return released.evolve({
          lastCreatedId: madeCollectionId(choice, failure),
        });
      }

      return Option.match(choiceToast(choice, failure), {
        onNone: Function.constant(released),
        onSome: (toast) => {
          return released.send(ToastProvider, toast);
        },
      });
    },
    FailedCopySnapshotId: ($) => {
      return $.send(ToastProvider, copyToast(false));
    },
    LoadedSnapshots: ($) => {
      const moves = movedAfterLoad($);

      const released = $.evolve({
        loadingAfter: Option.filter($.model.loadingAfter, Function.constant(Option.isNone(moves))),
      }).run(...Option.getOrElse(moves, Function.constant([])));

      return Option.match(failedAfterLoad($, moves), {
        onNone: Function.constant(released),
        onSome: (message) => {
          return released.send(ToastProvider, loadFailureToast(message));
        },
      });
    },
    OpenedSnapshot: ($, { id }) => {
      return $.evolve({
        shown: Option.some(id),
      }).run(namedSnapshot($.props.route, id));
    },
    RequestedCloseSnapshot: ($) => {
      return $.evolve({
        shown: placeOf($.props, $.model, $.queries).id,
      }).run(namedSnapshot($.props.route, undefined));
    },
    RequestedCollectionChoice: ($, { change }) => {
      if (isDeletionInFlight($.model.deleting, change)) {
        return $.model;
      }

      return $.evolve({
        card: placeOf($.props, $.model, $.queries).shown,
        deleting: (deleting) => {
          return startedDeletion(deleting, change);
        },
      }).run(
        saving(
          SnapshotChoiceSchema.cases.Collection.make({
            change,
          }),
        ),
      );
    },
    RequestedCopySnapshotId: ($, { id }) => {
      return $.run(
        CopySnapshotId.make({
          id,
        }),
      );
    },
    RequestedFilterSnapshots: ($, change) => {
      return Option.match(filterWrite($, change), {
        onNone: Function.constant($.model),
        onSome: (write) => {
          return $.evolve({
            isTouched: true,
          }).run(write);
        },
      });
    },
    RequestedMoreSnapshots: ($) => {
      if (!hasMoreToLoad($.queries.snapshots)) {
        return $.model;
      }

      return $.loadMore('snapshots');
    },
    RequestedMoveSnapshot: ($, { direction }) => {
      const place = placeOf($.props, $.model, $.queries);

      return Option.match(place[direction], {
        onNone: () => {
          if (direction === 'previous' || !place.loadsNext) {
            return $.model;
          }

          return $.evolve({
            loadingAfter: place.id,
          }).loadMore('snapshots');
        },
        onSome: ({ id }) => {
          return $.evolve({
            card: Option.none(),
            shown: Option.some(id),
          }).run(namedSnapshot($.props.route, id));
        },
      });
    },
    RequestedRejectSnapshot: ($, { id }) => {
      const moved = leavingTo(placeOf($.props, $.model, $.queries), id);

      return $.evolve({
        shown: (shown) => {
          return shownAfterReject(shown, moved);
        },
      }).run(
        ReadRejectionTime.make({
          id,
          isRejected: true,
        }),
        ...Option.toArray(
          Option.map(moved, (target) => {
            return namedSnapshot($.props.route, Option.getOrUndefined(target));
          }),
        ),
      );
    },
    RequestedRetrySnapshots: ($) => {
      return Option.match(retryOf($), {
        onNone: Function.constant($.model),
        onSome: (retry) => {
          return $.run(RetrySnapshotList.make(retry));
        },
      });
    },
    RequestedSaveAssessmentSnapshot: ($, assessment) => {
      return $.evolve({
        assessments: (runs) => {
          return startedRun(runs, assessment.id);
        },
      }).run(saving(SnapshotChoiceSchema.cases.Assessment.make(Struct.omit(assessment, ['_tag']))));
    },
    RequestedSaveDefaultsSnapshots: ($) => {
      return $.run(saving(SnapshotChoiceSchema.cases.Defaults.make(Struct.omit(shownQuery($.props, $.model, $.queries), ['text']))));
    },
    RequestedToggleFavoriteSnapshot: ($, { id }) => {
      return Option.match(favoriteChoiceOf(id, $), {
        onNone: Function.constant($.model),
        onSome: (choice) => {
          return $.evolve({
            card: placeOf($.props, $.model, $.queries).shown,
          }).run(saving(SnapshotChoiceSchema.cases.Favorite.make(choice)));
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
 * The Snapshot Finder's page, answering its queries and commands through the Studio RPC client the entry provides: over
 * HTTP in the browser and in process on the server.
 */
export const SnapshotsPage = SnapshotsPageNoDeps.pipe(Component.provide([...SNAPSHOTS_PAGE_QUERY_LAYERS, CopySnapshotId.layer, RetrySnapshotList.layer, SaveSnapshotChoice.layer]));
