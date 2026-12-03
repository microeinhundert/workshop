import { Effect, Function, Layer } from 'effect';

import { countBySearch } from '#src/features/tracker/lib/issue-count.ts';
import { ACTIVE_SPRINT_OPERATION, CHILDREN_OPERATION, FIELDS_OPERATION, FIND_RECENT_OPERATION, LINK_OPERATION, RANK_OPERATION, TRACKER_WHOAMI_OPERATION } from '#src/features/tracker/model/tracker-board-operations.ts';
import { COUNT_OPERATION, CREATE_ISSUE_OPERATION, GET_COMMENTS_OPERATION, GET_ISSUE_OPERATION, SEARCH_OPERATION, TRACKER_CAPABILITIES_OPERATION, TRANSITION_OPERATION, UPDATE_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import { Tracker, type TrackerPort } from '#src/features/tracker/model/tracker.ts';
import { externalAdapterCalls } from '#src/shared/api/external-adapter.ts';
import { listedOrFallback } from '#src/shared/lib/operation-fallback.ts';
import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';

/**
 * The tracker an executable answers, on the process spawner of the context: its `capabilities` are asked once and
 * every other operation runs only when they list it; `count` pages through `search` when they do not, or when the
 * executable answers it with `unsupported`.
 */
const makeExternalTracker = Effect.fn('makeExternalTracker')(function* (external: ExternalExecutable) {
  const { call, capabilities, listed } = yield* externalAdapterCalls(external, TRACKER_CAPABILITIES_OPERATION);
  const search = listed(SEARCH_OPERATION);

  const port: TrackerPort = {
    activeSprint: listed(ACTIVE_SPRINT_OPERATION),
    capabilities: Function.constant(capabilities),
    children: listed(CHILDREN_OPERATION),
    count: (input) => {
      return listedOrFallback(capabilities, COUNT_OPERATION.name, {
        call: call(COUNT_OPERATION)(input),
        fallback: countBySearch(search, input.query),
      });
    },
    createIssue: listed(CREATE_ISSUE_OPERATION),
    fields: listed(FIELDS_OPERATION),
    findRecent: listed(FIND_RECENT_OPERATION),
    getComments: listed(GET_COMMENTS_OPERATION),
    getIssue: listed(GET_ISSUE_OPERATION),
    link: listed(LINK_OPERATION),
    rank: listed(RANK_OPERATION),
    search,
    transition: listed(TRANSITION_OPERATION),
    update: listed(UPDATE_OPERATION),
    whoami: listed(TRACKER_WHOAMI_OPERATION),
  };

  return Tracker.of(port);
});

/**
 * The `Tracker` an executable of the protocol answers (`<executable> <operation>`, `{executable, timeout}`), in any
 * language: one call of the executable per operation, under its timeout, failing with the protocol's failures. It
 * needs a process spawner, such as the one of `NodeServices.layer`.
 */
export const externalTracker = (external: ExternalExecutable) => {
  return Layer.effect(Tracker, makeExternalTracker(external));
};
