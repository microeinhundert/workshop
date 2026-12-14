import { Command, Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Effect, Function, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { pollGroups } from '#src/features/generations/client/group-polls.ts';
import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import { GroupFolders, GroupFoldersCount, groupFoldersProps } from '#src/features/generations/ui/group-folders/group-folders.ts';
import { GroupsPageMessage, GroupsPageModel, resolvedZone } from '#src/pages/groups/groups-page/groups-page-messages.ts';
import { followingGroups, generatingGroups } from '#src/pages/groups/groups-page/groups-page-queries.ts';
import { isRetryable, retryOptions } from '#src/shared/client/retry-options.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { knownZone, viewerZone } from '#src/shared/client/viewer-zone.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { ListingStartSchema } from '#src/shared/model/listing-start.ts';
import { ANSWERS_AFTER, isListingTransition, JOINED_ENTER } from '#src/shared/ui/listing-answers.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * Loads the page of groups again, for the "Try again" of a failed listing: it does nothing itself, and its run marks
 * the entry of the page it starts at stale, which refetches it.
 */
export class RetryGroups extends Command.Service<RetryGroups>()(
  '@microeinhundert/studio-site/pages/groups/groups-page/groups-page/RetryGroups',
  retryOptions(ListingStartSchema, (start) => {
    return [ListGroups.entry(start)];
  }),
) {
  /**
   * The command, which needs nothing: its invalidation does the work.
   */
  static readonly layer = this.toLayer(Function.constant(Effect.void));
}

/**
 * Polls the groups its arguments name once, as the group's own page does while it follows a group, which saves each
 * group's summary from its members, and answers `CompletedPollGroups`; its run then marks the entry of the page the
 * groups start at stale, which loads the saved summaries again.
 */
export class PollGroups extends Command.Service<PollGroups>()('@microeinhundert/studio-site/pages/groups/groups-page/groups-page/PollGroups', {
  args: {
    groups: Schema.Array(GenerationRefSchema),
    start: ListingStartSchema,
  },
  invalidates: ({ start }) => {
    return [ListGroups.entry(start)];
  },
  mode: 'queue',
  success: GroupsPageMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return ({ groups }) => {
        return pollGroups(studioRpcClient, groups).pipe(Effect.as(GroupsPageMessage.CompletedPollGroups()));
      };
    }),
  );
}

/**
 * The groups page without its query layer: it reads one page of the groups listing at the start its props name and
 * derives the listing's props from the query's result on every render, so its model holds no copy of fetched data.
 * While the page lists a group that generates, the browser polls those groups once per check interval, which saves
 * their summaries, and the listing loads them again. A
 * history entry saves it as never listed, so after Back the page it restores is simply there again.
 */
export const GroupsPageNoDeps = Html.component({
  message: GroupsPageMessage,
  model: GroupsPageModel,
  name: 'GroupsPage',
  props: Schema.Struct({
    start: ListingStartSchema,
  }),
  queries: {
    groups: {
      args: ({ props }) => {
        return props.start;
      },
      onChange: () => {
        return GroupsPageMessage.ChangedGroups();
      },
      query: ListGroups,
    },
  },
  restore: (model) => {
    return GroupsPageModel.make({
      ...model,
      isPolling: false,
      listed: 'never',
    });
  },
}).make({
  head: () => {
    return [Head.title('Groups')];
  },
  init: () => {
    return {
      isPolling: false,
      listed: 'never',
      zone: Option.none(),
    };
  },
  subscriptions: ($) => {
    return [viewerZone(resolvedZone), ...followingGroups($.queries.groups, GroupsPageMessage.TickedGroupsFollow())];
  },
  update: {
    ChangedGroups: ($) => {
      if (!AsyncResult.isSuccess($.queries.groups) || $.queries.groups.waiting) {
        return $.model;
      }

      const next = $.evolve({
        listed: ANSWERS_AFTER.get($.model.listed),
      });

      if (!isListingTransition($.model.listed, false)) {
        return next;
      }

      return next.viewTransition(['groups']);
    },
    ClickedRetry: ($) => {
      if (!isRetryable($.queries.groups)) {
        return $.model;
      }

      return $.run(RetryGroups.make($.props.start));
    },
    CompletedPollGroups: ($) => {
      return $.evolve({
        isPolling: false,
      });
    },
    ResolvedZone: ($, { zone }) => {
      return $.evolve(knownZone(zone));
    },
    TickedGroupsFollow: ($) => {
      const groups = generatingGroups($.queries.groups);

      if ($.model.isPolling || groups.length === 0) {
        return $.model;
      }

      return $.evolve({
        isPolling: true,
      }).run(
        PollGroups.make({
          groups,
          start: $.props.start,
        }),
      );
    },
  },
  view: (h, model) => {
    const groupFolders = groupFoldersProps(h.queries.groups, {
      enter: JOINED_ENTER.get(model.listed),
      start: h.props.start,
      zone: model.zone,
    });

    return PageShell(h, {
      content: GroupFolders(h, {
        onRetry: GroupsPageMessage.ClickedRetry(),
        props: groupFolders,
      }),
      heading: [
        PageHeader(h, {
          facts: GroupFoldersCount(h, {
            props: groupFolders,
          }),
          props: {
            subline: 'Images made together, one card each.',
            title: 'Groups',
          },
        }),
      ],
    });
  },
});

/**
 * The groups page, answering its query through the Studio RPC client the entry provides: over HTTP in the browser and
 * in process on the server.
 */
export const GroupsPage = GroupsPageNoDeps.pipe(Component.provide([ListGroups.layer, PollGroups.layer, RetryGroups.layer]));
