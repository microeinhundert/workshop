import { Component, Head, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import type { Enter } from '@studio/ui/primitives/motion/motion.ts';
import { Function, Match, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import { ListingStartSchema } from '#src/features/generations/model/listing-start.ts';
import { GroupFolders, GroupFoldersCount, groupFoldersProps } from '#src/features/generations/ui/group-folders/group-folders.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * What the groups page is told: its listing query wrote a result. A settled page after the first one swaps in under a
 * view transition, so a folder that left the listing fades out while the others glide to their new places; the
 * browser host skips it under reduced motion.
 */
export const GroupsPageMessage = UiSchema.TaggedEnum({
  ChangedGroups: {},
});

/**
 * The groups page's UI state: how often its listing query has answered with a page, `never`, `once` or `again`. The
 * groups of the first page shown are simply there; a group that joins a later one rises into place.
 */
export const GroupsPageModel = Schema.Struct({
  listed: Schema.Literals(['again', 'never', 'once']),
});

/**
 * How often the groups listing has answered with a page, as {@link GroupsPageModel} counts it.
 */
type GroupsListed = (typeof GroupsPageModel.Type)['listed'];

/**
 * How often the listing has answered with a page once it answered with one more.
 */
const LISTED_AFTER: Readonly<Record<GroupsListed, GroupsListed>> = {
  again: 'again',
  never: 'once',
  once: 'again',
};

/**
 * How a group that joins the listing enters: it rises in only once the listing settled on a page after the first.
 */
const JOINED_GROUP_ENTER: Readonly<Record<GroupsListed, Enter>> = {
  again: 'rise',
  never: 'none',
  once: 'none',
};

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
        listed: LISTED_AFTER[$.model.listed],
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
    const groupFolders = groupFoldersProps(h.queries.groups, h.props.start, JOINED_GROUP_ENTER[model.listed]);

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
