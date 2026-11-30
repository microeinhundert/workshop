import { Command, Component, Head, Router } from '@effect/ui';
import { Html, HtmlHead } from '@effect/ui/html';
import { PageTransition } from '@studio/ui/shared/ui/page-transition/page-transition.ts';
import { SkipLink } from '@studio/ui/shared/ui/skip-link/skip-link.ts';
import { StudioToasts } from '@studio/ui/shared/ui/studio-toasts/studio-toasts.ts';
import { Option } from 'effect';

import { StudioAppRouteContent } from '#src/app/ui/studio-app/studio-app-content.ts';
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
 * Whether a change of route leads to another page: a path of its own, which mounts a fresh page, rather than a change
 * to the search of the page shown, which updates it in place.
 */
const isOtherPage = (shown: typeof StudioRoute.Type, next: typeof StudioRoute.Type) => {
  return StudioRoute.printPath(shown) !== StudioRoute.printPath(next);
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
 * Takes the rejection of a snapshot back when the Undo button of its toast is pressed. The toast belongs to the root, not
 * to the page that rejected the snapshot, so the root issues the run, declared as every save of a choice is
 * (`CHOICE_SAVE`) and answering with its own message, a failure included. It is a run of its own instance, which
 * nothing orders with the page's run that rejected the snapshot; the time of the press each run carries does.
 */
export class UndoSnapshotRejection extends Command.Service<UndoSnapshotRejection>()('@studio/site/app/ui/studio-app/studio-app/UndoSnapshotRejection', {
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
 * `PageTransition` that lets every page after the first rise in, followed by
 * the stack of toasts, whose Undo button of a rejected snapshot takes the rejection back, that every update beneath it posts to with `$.send(ToastProvider, Toasts.show(…))`; it prefetches the
 * queries of the page a link or a push leads to (`studioPrefetch`). Without the query layers that prefetch needs.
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
        failedUndo: Option.none(),
        isEntering: $.model.isEntering || isOtherPage($.model.route, route),
        route,
      };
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
        onNone: () => {
          return $.model;
        },
        onSome: (snapshotId) => {
          return $.run(
            UndoSnapshotRejection.make({
              choice: SnapshotChoiceSchema.cases.Rejection.make({
                id: snapshotId,
                isRejected: false,
              }),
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
              path: StudioRoute.printPath(model.route),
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
