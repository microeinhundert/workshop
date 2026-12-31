import { Array, Effect, Match, Option } from 'effect';

import { forgetUnstored, keepUnstored, takeUnstored } from '#src/features/keeping/api/unstored-events.ts';
import { Allow, BlockStop, Context, type HookCall, type SessionId, type ToolCall } from '#src/features/keeping/model/hook-call.ts';
import { eventsOf, isStoring, writtenCollections } from '#src/features/keeping/model/tool-call.ts';
import { isToldIn } from '#src/features/keeping/model/visible-events.ts';
import { followedPage } from '#src/shared/api/page-id.ts';
import type { PageId } from '#src/shared/model/page-id.ts';

/**
 * How a session stores something.
 */
const HOW_TO_STORE = 'Check each change with `npx --no-install dashboard write`, and store what it prints with the tool db_write. Without that tool, say in your report what is to be stored. projects/owner-dashboard/docs/writing.md says what goes where.';

/**
 * What happened, in one line.
 */
const sentenceOf = (events: readonly string[]) => {
  return `The Dashboard does not say yet: ${Array.join(events, '; ')}`;
};

/**
 * Keeps what a call did that the owner sees, and says so at once.
 */
const afterCall = Effect.fnUntraced(function* (call: ToolCall, page: PageId) {
  const session = call.session_id;

  if (isStoring(call, page)) {
    const written = writtenCollections(call);

    yield* forgetUnstored(session, (event) => {
      return isToldIn(event, written);
    });

    return Allow.make({});
  }

  const events = eventsOf(call);

  if (Array.isReadonlyArrayEmpty(events)) {
    return Allow.make({});
  }

  yield* keepUnstored({
    call: call.tool_use_id,
    events,
    session,
  });

  return Context.make({
    text: `${sentenceOf(events)}\n${HOW_TO_STORE}`,
  });
});

/**
 * Holds the end of a turn where something is not stored. It holds a turn once
 * for each event, so that a session that cannot store it still comes to its end.
 */
const atTurnEnd = Effect.fnUntraced(function* (session: SessionId) {
  const events = yield* takeUnstored(session);

  if (Array.isReadonlyArrayEmpty(events)) {
    return Allow.make({});
  }

  return BlockStop.make({
    fix: HOW_TO_STORE,
    reason: sentenceOf(events),
  });
});

/**
 * What a session is told after a call and at the end of a turn, so that the Dashboard never falls behind. A machine
 * without the address of the page, such as one of CI, follows no Dashboard.
 */
export const keeping = Effect.fn('keeping')(function* (call: HookCall) {
  const page = yield* followedPage;

  if (Option.isNone(page)) {
    return Allow.make({});
  }

  return yield* Match.value(call).pipe(
    Match.when(
      {
        hook_event_name: 'PostToolUse',
      },
      (toolCall) => {
        return afterCall(toolCall, page.value);
      },
    ),
    Match.when(
      {
        hook_event_name: 'Stop',
      },
      ({ session_id: session }) => {
        return atTurnEnd(session);
      },
    ),
    Match.exhaustive,
  );
});
