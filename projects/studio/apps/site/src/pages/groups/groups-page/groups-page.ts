import { Command, Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Effect, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import { GroupFolders, GroupFoldersCount, groupFoldersProps } from '#src/features/generations/ui/group-folders/group-folders.ts';
import { GroupsPageMessage, GroupsPageModel } from '#src/pages/groups/groups-page/groups-page-messages.ts';
import { ListingStartSchema } from '#src/shared/model/listing-start.ts';
import { ANSWERS_AFTER, isListingTransition, JOINED_ENTER } from '#src/shared/ui/listing-answers.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * Loads the page of groups again, for the "Try again" of a failed listing: it does nothing itself, and its run marks
 * the entry of the page it starts at stale, which refetches it.
 */
export class RetryGroups extends Command.Service<RetryGroups>()('@microeinhundert/studio-site/pages/groups/groups-page/groups-page/RetryGroups', {
  args: ListingStartSchema,
  invalidates: (start) => {
    return [ListGroups.entry(start)];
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
 * The groups page without its query layer: it reads one page of the groups listing at the start its props name and
 * derives the listing's props from the query's result on every render, so its model holds no copy of fetched data. A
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
      listed: 'never',
    });
  },
}).make({
  head: () => {
    return [Head.title('Groups')];
  },
  init: () => {
    return {
      listed: 'never',
    };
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
      if ($.queries.groups.waiting) {
        return $.model;
      }

      return $.run(RetryGroups.make($.props.start));
    },
  },
  view: (h, model) => {
    const groupFolders = groupFoldersProps(h.queries.groups, h.props.start, JOINED_ENTER.get(model.listed));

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
export const GroupsPage = GroupsPageNoDeps.pipe(Component.provide([ListGroups.layer, RetryGroups.layer]));
