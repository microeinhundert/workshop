import type { CollectionName } from '@microeinhundert/owner-dashboard-documents';
import { Array, Effect, Function, Match, Option, Schema, String } from 'effect';

import { forgetUnstored, keepUnstored, takeUnstored } from '#src/features/keeping/api/unstored-events.ts';
import { Allow, BlockStop, Context, type HookCall, type SessionId, type ToolCall } from '#src/features/keeping/model/hook-call.ts';
import { isToldIn, visibleEvents } from '#src/features/keeping/model/visible-events.ts';
import { followsPage, pageIdOf } from '#src/shared/api/page-id.ts';
import { DocumentPathSchema } from '#src/shared/model/document-path.ts';
import type { PageId } from '#src/shared/model/page-id.ts';

/**
 * How a session stores something.
 */
const HOW_TO_STORE = 'Check each change with `npx --no-install dashboard write`, and store what it prints with the tool db_write. Without that tool, say in your report what is to be stored. projects/owner-dashboard/docs/writing.md says what goes where.';

/**
 * Reads the command of a call of the shell.
 */
const shellCommand = Schema.decodeUnknownOption(
  Schema.Struct({
    command: Schema.String,
  }),
);

/**
 * The documents that a call wrote, by the name each tool that writes has for them.
 */
const WrittenSchema = Schema.Array(
  Schema.Struct({
    path: Schema.String,
  }),
);

/**
 * Reads what a call wrote.
 */
const readWritten = Schema.decodeUnknownOption(
  Schema.Struct({
    files: Schema.optionalKey(WrittenSchema),
    ops: Schema.optionalKey(WrittenSchema),
  }),
);

/**
 * Reads where a document is stored.
 */
const readPath = Schema.decodeOption(DocumentPathSchema);

/**
 * The collections that a call wrote to.
 */
const writtenCollections = ({ tool_input: input }: ToolCall): readonly CollectionName[] => {
  const written = Option.match(readWritten(input), {
    onNone: Function.constant([]),
    onSome: ({ files = [], ops = [] }) => {
      return [...files, ...ops];
    },
  });

  const paths = Array.map(written, ({ path }) => {
    return readPath(path);
  });

  return Array.map(Array.getSomes(paths), ([collection]) => {
    return collection;
  });
};

/**
 * Whether a call has stored something on the page.
 */
const isStoring = ({ tool_input: input, tool_name: tool }: ToolCall, page: PageId) => {
  return String.includes(tool, 'db_write') && input.slug === page;
};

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

  const events = Option.match(shellCommand(call.tool_input), {
    onNone: Array.empty<string>,
    onSome: ({ command }) => {
      return visibleEvents(command);
    },
  });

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
  if (!(yield* followsPage)) {
    return Allow.make({});
  }

  const page = yield* pageIdOf(false);

  return yield* Match.value(call).pipe(
    Match.when(
      {
        hook_event_name: 'PostToolUse',
      },
      (toolCall) => {
        return afterCall(toolCall, page);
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
