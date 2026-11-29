import { Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Function, Match, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import { ListingStartSchema } from '#src/features/generations/model/listing-start.ts';
import { GroupsPageMessage, GroupsPageModel } from '#src/features/generations/pages/groups-page/groups-page-messages.ts';
import { GroupFolders, GroupFoldersCount, groupFoldersProps } from '#src/features/generations/ui/group-folders/group-folders.ts';
import { ANSWERS_AFTER, JOINED_ENTER } from '#src/features/generations/ui/listing-answers.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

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
        listed: ANSWERS_AFTER[$.model.listed],
      });

      return Match.value($.model.listed).pipe(
        Match.when('never', Function.constant(next)),
        Match.orElse(() => {
          return next.viewTransition(['groups']);
        }),
      );
    },
  },
  view: (h, model) => {
    const groupFolders = groupFoldersProps(h.queries.groups, h.props.start, JOINED_ENTER[model.listed]);

    return PageShell(h, {
      content: GroupFolders(h, {
        props: groupFolders,
      }),
      heading: [
        PageHeader(h, {
          facts: GroupFoldersCount(h, {
            props: groupFolders,
          }),
          props: {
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
export const GroupsPage = GroupsPageNoDeps.pipe(Component.provide(ListGroups.layer));
