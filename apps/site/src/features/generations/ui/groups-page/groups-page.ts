import { Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Schema } from 'effect';

import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import { ListingStartSchema } from '#src/features/generations/model/listing-start.ts';
import { GroupFolders, GroupFoldersCount, groupFoldersProps } from '#src/features/generations/ui/group-folders/group-folders.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

/**
 * The groups page without its query layer: it reads one page of the groups listing at the start its props name and
 * derives the listing's props from the query's result on every render, so its model holds no copy of fetched data.
 */
export const GroupsPageNoDeps = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: 'GroupsPage',
  props: Schema.Struct({
    start: ListingStartSchema,
  }),
  queries: {
    groups: {
      args: ({ props }) => {
        return props.start;
      },
      query: ListGroups,
    },
  },
}).make({
  head: () => {
    return [Head.title('Groups')];
  },
  init: () => {
    return {};
  },
  update: ($) => {
    return $.model;
  },
  view: (h) => {
    const groupFolders = groupFoldersProps(h.queries.groups, h.props.start);

    return PageShell(h, {
      content: GroupFolders(h, groupFolders),
      heading: [
        PageHeader(h, {
          facts: GroupFoldersCount(h, groupFolders),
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
