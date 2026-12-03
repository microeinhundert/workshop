import { Subscription } from '@effect/ui';
import { Array, Function, Option, Stream } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { pageGroups } from '#src/features/generations/model/group-folders.ts';
import type { GroupCardSchema, ListingPage } from '#src/features/generations/model/listing-views.ts';
import { POLL_CHECK_INTERVAL } from '#src/features/generations/model/polling-policy.ts';
import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * The name of the Subscription that follows the groups of the page that generate.
 */
export const FOLLOWING_GROUPS = 'following-groups';

/**
 * The result of the groups listing's query.
 */
type GroupsResult = AsyncResult.AsyncResult<ListingPage, StreamFailure>;

/**
 * Whether the group's members still generate, so its saved summary stays as it was until someone polls it.
 */
const isGenerating = (card: typeof GroupCardSchema.Type) => {
  return card.status === 'Generating';
};

/**
 * The groups of the page the listing holds that generate; none while it holds no page, and none once it failed, since
 * a failure keeps the previous page and the poll must not retry what "Try again" is shown for.
 */
const generatingCards = (groups: GroupsResult) => {
  if (AsyncResult.isFailure(groups)) {
    return [];
  }

  const cards = Option.match(AsyncResult.value(groups), {
    onNone: Function.constant<readonly (typeof GroupCardSchema.Type)[]>([]),
    onSome: pageGroups,
  });

  return Array.filter(cards, isGenerating);
};

/**
 * The addresses of the groups of the page that generate, to poll them; none while the listing loads again, since its
 * page is then about to be replaced.
 */
export const generatingGroups = (groups: GroupsResult): readonly GenerationRef[] => {
  if (groups.waiting) {
    return [];
  }

  return Array.map(generatingCards(groups), (card) => {
    return {
      draftId: card.draftId,
      requestId: card.requestId,
    };
  });
};

/**
 * Tells the page, once it runs in the browser and while its page lists a group that generates, to poll those groups
 * once per check interval, the first one interval after it starts so that hydration stays free of fetches, as the
 * group's own page follows its progress; nothing otherwise. A Subscription never runs on the server, whose render shows
 * the saved summaries.
 */
export const followingGroups = <Msg>(groups: GroupsResult, followed: Msg) => {
  const generating = generatingCards(groups);

  if (!Array.isReadonlyArrayNonEmpty(generating)) {
    return [];
  }

  return [
    Subscription.make(FOLLOWING_GROUPS, [], () => {
      return Stream.tick(POLL_CHECK_INTERVAL).pipe(Stream.drop(1), Stream.as(followed));
    }),
  ];
};
