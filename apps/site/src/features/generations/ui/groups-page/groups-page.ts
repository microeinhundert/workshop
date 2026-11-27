import { Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Schema } from 'effect';

import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import { ListingStartSchema } from '#src/features/generations/model/listing-start.ts';
import { GroupFolders, groupFoldersProps } from '#src/features/generations/ui/group-folders/group-folders.ts';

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
    return h.main.attr('id', 'main').children(h.h1.children('Groups'), GroupFolders(h, groupFoldersProps(h.queries.groups)));
  },
});

/**
 * The groups page, answering its query through the Studio RPC client the entry provides: over HTTP in the browser and
 * in process on the server.
 */
export const GroupsPage = GroupsPageNoDeps.pipe(Component.provide(ListGroups.layer));
