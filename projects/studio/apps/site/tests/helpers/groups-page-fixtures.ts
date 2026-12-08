import { Component } from '@effect/ui';
import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { DateTime, Effect, Function, Option } from 'effect';

import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { GroupsPageMessage } from '#src/pages/groups/groups-page/groups-page-messages.ts';
import { GroupsPageNoDeps, PollGroups, RetryGroups } from '#src/pages/groups/groups-page/groups-page.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import type { OperationError } from '#src/shared/model/studio-failures.ts';

import topbar from '#src/shared/ui/page-header/page-header.module.css';

/**
 * A ready group of two images.
 */
export const READY_GROUP: ListingPage['generations'][number] = {
  count: 2,
  counts: {
    active: 0,
    deleted: 0,
    failed: 0,
    ready: 2,
    unknown: 0,
  },
  coverRequestId: Option.none(),
  created: DateTime.makeUnsafe(0),
  draftId: DraftIdSchema.make('draft'),
  input: {
    prompt: 'A portrait in a linen suit',
  },
  kind: 'group',
  requestId: RequestIdSchema.make('group'),
  resolution: '1k',
  status: 'Ready',
  viewUrl: '/groups/draft/group',
};

/**
 * A page of one ready group of two images.
 */
export const ONE_GROUP: ListingPage = {
  generations: [READY_GROUP],
  nextCursor: Option.none(),
  previousCursor: Option.none(),
};

/**
 * A page that lists no group.
 */
export const NO_GROUPS: ListingPage = {
  generations: [],
  nextCursor: Option.none(),
  previousCursor: Option.none(),
};

/**
 * The groups page with its listing answered by the given fetch.
 */
export const groupsPageAnswering = (fetch: Effect.Effect<ListingPage, OperationError>) => {
  return GroupsPageNoDeps.pipe(Component.provide([ListGroups.toLayer(fetch.pipe(Function.constant, Effect.succeed)), PollGroups.toLayer(Function.constant(Effect.succeed(GroupsPageMessage.CompletedPollGroups()))), RetryGroups.layer]));
};

/**
 * The listing's loading announcement.
 */
export const STATUS = HtmlLocator.role('status');

/**
 * The page header's facts: the groups count.
 */
export const FACTS = Locator.attr('class', topbar.facts);

/**
 * The listing's region while it loads.
 */
export const BUSY = Locator.attr('aria-busy', 'true');

/**
 * The page's props: the newest groups.
 */
export const NEWEST = {
  start: {},
};
