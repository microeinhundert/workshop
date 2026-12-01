import { Command, Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { BUSY, failedFor, IDLE, isBusy } from '@studio/ui/shared/model/mutation-progress.ts';
import { Effect, Number, Option, Predicate } from 'effect';

import { invalidatesGenerations } from '#src/features/generations/client/generation-commands.ts';
import { RETRY_GENERATIONS } from '#src/features/generations/client/generation-retry.ts';
import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { GroupProgress } from '#src/features/generations/client/progress-queries.ts';
import { closingTile, keyAt, openingTile, viewerPlace, viewerPosition } from '#src/features/results/model/viewer-place.ts';
import { replacedImage } from '#src/features/results/ui/replaced-image/replaced-image.ts';
import { GroupPageBody } from '#src/pages/groups/group-page/group-page-body.ts';
import { groupViewerImages, isStatusRefreshing, settledImages } from '#src/pages/groups/group-page/group-page-content.ts';
import { GroupPageEvents, GroupPageMessage, GroupPageModel, GroupPageProps, replacedWith } from '#src/pages/groups/group-page/group-page-messages.ts';
import { contentOf, failedLookup, generatingGroup } from '#src/pages/groups/group-page/group-page-queries.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { namedImage } from '#src/shared/model/routes/studio-route.ts';

/**
 * Deletes the group its arguments address with every image in it, refreshing every query that shows generations. It
 * answers with the page's own message, a failure included.
 */
export class DeleteGroup extends Command.Service<DeleteGroup>()('@studio/site/pages/groups/group-page/group-page/DeleteGroup', {
  args: GenerationRefSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: GroupPageMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (address) => {
        return studioRpcClient.DeleteGroup(address).pipe(
          settleCall({
            onFailure: (message) => {
              return GroupPageMessage.FailedDeleteGroup({
                message,
              });
            },
            onSuccess: () => {
              return GroupPageMessage.SucceededDeleteGroup();
            },
          }),
        );
      };
    }),
  );
}

/**
 * Loads the group again: it does nothing itself, and its run marks the entries of the saved group and of its progress
 * stale, which fetches the one and reopens the other.
 */
export class RefreshGroup extends Command.Service<RefreshGroup>()('@studio/site/pages/groups/group-page/group-page/RefreshGroup', {
  args: GenerationRefSchema,
  invalidates: (address) => {
    return [GroupStatus.entry(address), GroupProgress.entry(address)];
  },
  mode: 'queue',
}) {
  /**
   * The command, which needs nothing: its invalidation does the work.
   */
  static readonly layer = this.toLayer(() => {
    return Effect.void;
  });
}

/**
 * Loads the group again after its page failed to load it: it does nothing itself, and its run marks the entries of
 * every query that shows generations stale, which refetches the watched ones.
 */
export class RetryGroup extends Command.Service<RetryGroup>()('@studio/site/pages/groups/group-page/group-page/RetryGroup', RETRY_GENERATIONS) {
  /**
   * The command, which needs nothing: its invalidation does the work.
   */
  static readonly layer = this.toLayer(() => {
    return Effect.void;
  });
}

/**
 * The group's page without its layers: the hero with the group's status and controls, its images in a column and the
 * composition they share. It reads the saved group and, after a refresh or an addition and once the browser found the
 * group generating, follows its progress, deriving what it shows from the two queries on every render, so its Model
 * holds no copy of fetched data; the server renders the saved group alone. Pressing an image opens it in the viewer,
 * whose image is the address's `?image=`, which the page writes into its route's search itself (`namedImage`, a
 * `Router.patchSearch`); "Delete group" asks in an alert dialog before it deletes
 * the group, and a deletion that empties or deletes the group leaves for the groups (`RequestedGroups`); a group it
 * cannot load reports its failure (`FailedLookup`), which the server answers with.
 */
export const GroupPageNoDeps = Html.component({
  events: GroupPageEvents,
  message: GroupPageMessage,
  model: GroupPageModel,
  name: 'GroupPage',
  props: GroupPageProps,
  queries: {
    progress: {
      args: ({ model, props }) => {
        return Option.getOrUndefined(
          Option.liftPredicate(props.route.params, () => {
            return model.isFollowing;
          }),
        );
      },
      onChange: () => {
        return GroupPageMessage.ChangedGroup();
      },
      query: GroupProgress,
    },
    saved: {
      args: ({ props }) => {
        return props.route.params;
      },
      onChange: () => {
        return GroupPageMessage.ChangedGroup();
      },
      query: GroupStatus,
    },
  },
  restore: (model) => {
    return GroupPageModel.make({
      ...model,
      deletionProgress: IDLE,
      isDeleting: false,
      opener: Option.none(),
    });
  },
}).make({
  head: () => {
    return [Head.title('Group')];
  },
  init: () => {
    return {
      deletionProgress: IDLE,
      isDeleting: false,
      isFollowing: false,
      opener: Option.none(),
      opening: 0,
      shownAt: Option.none(),
    };
  },
  subscriptions: ($) => {
    const replaced = Option.flatMap(settledImages(contentOf($.queries)), (images) => {
      return replacedImage(viewerPlace($.props.route.search, $.model), images, replacedWith);
    });

    return [...Option.toArray(replaced), ...generatingGroup($.model, $.queries.saved, GroupPageMessage.FoundGroupGenerating())];
  },
  update: {
    AddedImages: ($) => {
      return $.evolve({
        isFollowing: true,
      }).run(RefreshGroup.make($.props.route.params));
    },
    ChangedGroup: ($) => {
      const failed = failedLookup($.queries);

      if (Option.isSome(failed)) {
        return $.emit(failed.value);
      }

      const position = Option.flatMap(settledImages(contentOf($.queries)), (images) => {
        return viewerPosition(viewerPlace($.props.route.search, $.model), images);
      });

      return $.evolve({
        shownAt: Option.orElse(position, () => {
          return $.model.shownAt;
        }),
      });
    },
    ClickedConfirmDeleteGroup: ($) => {
      if (isBusy($.model.deletionProgress)) {
        return $.model;
      }

      return $.evolve({
        deletionProgress: BUSY,
      }).run(DeleteGroup.make($.props.route.params));
    },
    ClickedDeleteGroup: ($) => {
      return $.evolve({
        deletionProgress: IDLE,
        isDeleting: true,
      });
    },
    ClickedRefresh: ($) => {
      if (isStatusRefreshing(contentOf($.queries))) {
        return $.model;
      }

      return $.evolve({
        isFollowing: true,
      }).run(RefreshGroup.make($.props.route.params));
    },
    ClickedRetry: ($) => {
      return $.run(RetryGroup.make({}));
    },
    ClosedViewer: ($) => {
      return $.evolve({
        opener: Option.none(),
      });
    },
    DeletedImageViewer: ($, { emptiedGroup }) => {
      if (!emptiedGroup) {
        return $.model;
      }

      return $.emit(GroupPageEvents.RequestedGroups());
    },
    FailedDeleteGroup: ($, { message }) => {
      return $.evolve({
        deletionProgress: failedFor(message),
      });
    },
    FoundGroupGenerating: ($) => {
      return $.evolve({
        isFollowing: true,
      });
    },
    KeptGroup: ($) => {
      if (isBusy($.model.deletionProgress)) {
        return $.model;
      }

      return $.evolve({
        isDeleting: false,
      });
    },
    OpenedImage: ($, { index }) => {
      return Option.match(
        Option.flatMap(settledImages(contentOf($.queries)), (images) => {
          return keyAt(images, index);
        }),
        {
          onNone: () => {
            return $.model;
          },
          onSome: (image) => {
            return $.evolve({
              opener: Option.some(openingTile(image)),
              opening: Number.increment,
              shownAt: Option.some(index),
            }).run(namedImage($.props.route, image));
          },
        },
      );
    },
    ReplacedImage: ($, { image }) => {
      return $.evolve({
        opening: Number.increment,
      }).run(namedImage($.props.route, image));
    },
    RequestedCloseViewer: ($) => {
      return $.evolve({
        opener: Option.map(closingTile),
        opening: Number.increment,
      }).run(namedImage($.props.route, undefined));
    },
    ShowedViewer: ($, { index }) => {
      const key = keyAt(groupViewerImages(contentOf($.queries)).images, index);

      if (Predicate.isUndefined($.props.route.search.image) || Option.isNone(key)) {
        return $.model;
      }

      return $.evolve({
        opening: Number.increment,
        shownAt: Option.some(index),
      }).run(namedImage($.props.route, key.value));
    },
    SucceededDeleteGroup: ($) => {
      return $.evolve({
        deletionProgress: IDLE,
        isDeleting: false,
      }).emit(GroupPageEvents.RequestedGroups());
    },
  },
  view: (h, model) => {
    return GroupPageBody(h, {
      props: {
        model,
        place: viewerPlace(h.props.route.search, model),
        queries: h.queries,
      },
    });
  },
});

/**
 * The group's page, answering its queries, its refresh and its deletion through the Studio RPC client the entry
 * provides: over HTTP in the browser and in process on the server.
 */
export const GroupPage = GroupPageNoDeps.pipe(Component.provide([DeleteGroup.layer, RefreshGroup.layer, RetryGroup.layer, GroupStatus.layer, GroupProgress.layer]));
