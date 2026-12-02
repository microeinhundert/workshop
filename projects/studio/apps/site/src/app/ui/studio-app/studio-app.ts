import { Command, Component, Head, Router } from '@effect/ui';
import { Html, HtmlHead } from '@effect/ui/html';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { PageTransition } from '@microeinhundert/studio-ui/shared/ui/page-transition/page-transition.ts';
import { SkipLink } from '@microeinhundert/studio-ui/shared/ui/skip-link/skip-link.ts';
import { StudioToasts } from '@microeinhundert/studio-ui/shared/ui/studio-toasts/studio-toasts.ts';
import { DateTime, Effect, Function, Option, Tuple } from 'effect';

import { pageKeyOf, StudioAppRouteContent } from '#src/app/ui/studio-app/studio-app-content.ts';
import { StudioAppMessage, StudioAppModel, StudioAppProps } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { StudioAppUndoFailure } from '#src/app/ui/studio-app/studio-app-notice.ts';
import { dockPageOf, StudioDock } from '#src/app/ui/studio-dock/studio-dock.ts';
import { STUDIO_PAGE_QUERIES, studioPrefetch } from '#src/app/ui/studio-prefetch.ts';
import { CHOICE_SAVE, saveChoice, SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { rejectedSnapshotOf } from '#src/features/snapshots/model/snapshot-undo-toast.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * Whether a change of route leads to another page: a page key of its own (`pageKeyOf`), which mounts a fresh page,
 * rather than a change to the search of the page shown, which updates it in place; the Snapshot Finder's search and
 * favorites are one page.
 */
const isOtherPage = (shown: typeof StudioRoute.Type, next: typeof StudioRoute.Type) => {
  return pageKeyOf(shown) !== pageKeyOf(next);
};

/**
 * What an `update` of the Studio root is given; it must follow the component's queries and reads if those are added.
 */
type StudioAppUpdate = Component.Update<typeof StudioAppModel.Type, typeof StudioAppMessage.Type, never, typeof StudioAppProps.Type>;

/**
 * The messages of the Studio root with the given tags, so a handler shared by several of them is typed by the schema.
 */
type StudioAppMessageOf<Tag extends (typeof StudioAppMessage.Type)['_tag']> = Extract<
  typeof StudioAppMessage.Type,
  {
    readonly _tag: Tag;
  }
>;

/**
 * The root's answer to a page's report that the record its address names could not be loaded: it holds the failure
 * until the next navigation.
 */
const failedLookup = ($: StudioAppUpdate, { failure }: StudioAppMessageOf<'FailedLookupGroupPage' | 'FailedLookupResultPage'>) => {
  return $.evolve({
    failedLookup: Option.some(failure),
  });
};

/**
 * Reads the time of a press of an Undo button by the browser's clock, the time its undo carries, so the Worker keeps
 * the later press of the rejection and its undo, by the browser's clock, whatever order their saves reach it in. Its
 * runs queue per snapshot, as the page's `ReadRejectionTime` does.
 */
export const ReadUndoTime = Command.make(
  '@microeinhundert/studio-site/app/ui/studio-app/studio-app/ReadUndoTime',
  {
    args: {
      id: SnapshotIdSchema,
    },
    group: Tuple.make('id'),
    mode: 'queue',
  },
  ({ id }) => {
    return Effect.map(DateTime.now, (chosenAt) => {
      return StudioAppMessage.CompletedReadUndoTime({
        chosenAt,
        id,
      });
    });
  },
);

/**
 * Takes the rejection of a snapshot back when the Undo button of its toast is pressed. The toast belongs to the root,
 * not to the page that rejected the snapshot, so the root issues the run, declared as every save of a choice is
 * (`CHOICE_SAVE`) and answering with its own message, a failure included. It is a run of its own instance, which
 * nothing orders with the page's run that rejected the snapshot; the time of the press each carries, read by the
 * browser's clock, does: the Worker keeps the later press.
 */
export class UndoSnapshotRejection extends Command.Service<UndoSnapshotRejection>()('@microeinhundert/studio-site/app/ui/studio-app/studio-app/UndoSnapshotRejection', {
  ...CHOICE_SAVE,
  success: StudioAppMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return ({ choice }) => {
        return saveChoice(studioRpcClient, choice).pipe(
          settleCall({
            onFailure: (message) => {
              return StudioAppMessage.FailedUndoSnapshotRejection({
                message,
              });
            },
            onSuccess: () => {
              return StudioAppMessage.SucceededUndoSnapshotRejection();
            },
          }),
        );
      };
    }),
  );
}

/**
 * The failure of the last undo of a rejection once the route changed: kept while the page (`pageKeyOf`) is the same, so a
 * change to its search or between the Snapshot Finder's search and favorites does not hide it, and cleared on a change
 * of page.
 */
const keptOnSamePage = (model: typeof StudioAppModel.Type, route: typeof StudioRoute.Type) => {
  return Option.filter(model.failedUndo, () => {
    return !isOtherPage(model.route, route);
  });
};

/**
 * The message for a press of the Undo button of the toast of an id.
 */
const pressedUndo = (toast: string) => {
  return StudioAppMessage.PressedToastUndo({
    toast,
  });
};

/**
 * The root of the Effect UI Studio: it holds the route, titles every page "{title} · FLUX Person Compose Studio" in
 * English and renders the route's page between the skip link and the dock that every Studio page shares, in a
 * `PageTransition` that lets every page after the first rise in, followed by the stack of toasts, whose Undo button of
 * a rejected snapshot takes the rejection back, that every update beneath it posts to with `$.send(ToastProvider,
 * Toasts.show(…))`; it prefetches the queries of the page a link or a push leads to (`studioPrefetch`). Without the
 * query layers that prefetch needs.
 */
export const StudioAppNoDeps = Html.component({
  message: StudioAppMessage,
  model: StudioAppModel,
  name: 'StudioApp',
  props: StudioAppProps,
}).make({
  head: () => {
    return [
      Head.titleTemplate((title) => {
        return `${title} · FLUX Person Compose Studio`;
      }),
      HtmlHead.lang('en'),
    ];
  },
  init: ($) => {
    return {
      ...$.props,
      failedLookup: Option.none(),
      failedUndo: Option.none(),
      isEntering: false,
    };
  },
  subscriptions: ({ model }) => {
    return [
      Router.subscription(StudioRoute, model.route, (route) => {
        return StudioAppMessage.ChangedRoute({
          route,
        });
      }),
      studioPrefetch,
    ];
  },
  update: {
    ChangedRoute: ($, { route }) => {
      return {
        failedLookup: Option.none(),
        failedUndo: keptOnSamePage($.model, route),
        isEntering: $.model.isEntering || isOtherPage($.model.route, route),
        route,
      };
    },
    CompletedReadUndoTime: ($, { chosenAt, id }) => {
      return $.run(
        UndoSnapshotRejection.make({
          choice: SnapshotChoiceSchema.cases.Rejection.make({
            chosenAt,
            id,
            isRejected: false,
          }),
        }),
      );
    },
    FailedLookupGroupPage: failedLookup,
    FailedLookupResultPage: failedLookup,
    FailedUndoSnapshotRejection: ($, { message }) => {
      return $.evolve({
        failedUndo: Option.some(message),
      });
    },
    PressedToastUndo: ($, { toast }) => {
      return Option.match(rejectedSnapshotOf(toast), {
        onNone: Function.constant($.model),
        onSome: (id) => {
          return $.run(
            ReadUndoTime.make({
              id,
            }),
          );
        },
      });
    },
    RequestedGroupsGroupPage: ($) => {
      return $.run(Router.push(StudioRoute, StudioRoute.Groups()).pipe(Command.asNoop));
    },
    RequestedLibraryResultPage: ($) => {
      return $.run(Router.push(StudioRoute, StudioRoute.Library()).pipe(Command.asNoop));
    },
    SucceededUndoSnapshotRejection: ($) => {
      return $.evolve({
        failedUndo: Option.none(),
      });
    },
  },
  view: (h, model) => {
    return StudioToasts(h, {
      onUndo: pressedUndo,
      view: (stack) => {
        return h.div(
          SkipLink(h),
          PageTransition(h, {
            props: {
              isEntering: model.isEntering,
              path: pageKeyOf(model.route),
            },
          }).children(
            StudioAppRouteContent(h, {
              props: model,
            }),
          ),
          stack,
          ...StudioAppUndoFailure(h, {
            props: model.failedUndo,
          }),
          ...StudioDock(h, {
            props: {
              active: dockPageOf(model.route),
            },
          }),
        );
      },
    });
  },
});

/**
 * The root of the Effect UI Studio with the query layers of the pages it prefetches (`STUDIO_PAGE_QUERIES`).
 */
export const StudioApp = StudioAppNoDeps.pipe(Component.provide([...STUDIO_PAGE_QUERIES, UndoSnapshotRejection.layer]));
