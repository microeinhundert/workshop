import { Array, Option, pipe, Schema, String } from 'effect';

import { AgentIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * The transcript line of a background agent's launch: the tool result Claude Code records with
 * `"status":"async_launched"` and the agent's id. Decoding ignores every other field.
 */
export const LaunchSchema = Schema.Struct({
  toolUseResult: Schema.Struct({
    agentId: AgentIdSchema,
    status: Schema.Literal('async_launched'),
  }),
});

/**
 * The transcript line of a completion notice Claude Code queued for the agent: an attachment of type
 * `queued_command` whose prompt is the `<task-notification>`.
 */
const QueuedNoticeSchema = Schema.Struct({
  attachment: Schema.Struct({
    prompt: Schema.String,
    type: Schema.Literal('queued_command'),
  }),
  type: Schema.Literal('attachment'),
});

/**
 * The transcript line of a completion notice delivered as a user message whose content is the `<task-notification>`
 * text itself; a tool result, whose content is a list of blocks, is never one.
 */
const UserNoticeSchema = Schema.Struct({
  message: Schema.Struct({
    content: Schema.String,
    role: Schema.Literal('user'),
  }),
  type: Schema.Literal('user'),
});

/**
 * A transcript line that may carry a background agent's completion notice, in either form Claude Code records it.
 */
export const NoticeSchema = Schema.Union([QueuedNoticeSchema, UserNoticeSchema]);

/**
 * Reads a transcript line as a background agent's launch, if it is one.
 */
const decodeLaunch = Schema.decodeUnknownOption(Schema.fromJsonString(LaunchSchema));

/**
 * Reads a transcript line as a notice the agent was handed, if it is one.
 */
const decodeNotice = Schema.decodeUnknownOption(Schema.fromJsonString(NoticeSchema));

/**
 * A completion notice: text that starts with `<task-notification>` and names its agent in the first `<task-id>` tag.
 */
const COMPLETION_NOTICE = /^\s*<task-notification>\s*<task-id>([^<]+)<\/task-id>/u;

/**
 * The lines of a transcript.
 */
const linesOf = (transcript: string) => {
  return pipe(transcript, String.split('\n'));
};

/**
 * The text of a notice line.
 */
const noticeText = (notice: typeof NoticeSchema.Type) => {
  if (Schema.is(QueuedNoticeSchema)(notice)) {
    return notice.attachment.prompt;
  }

  return notice.message.content;
};

/**
 * The agent a transcript line reports finished: a decoded notice whose text is a `<task-notification>`, never a
 * `<task-id>` quoted in a tool result or a file.
 */
const finishedAgentOf = (line: string) => {
  return pipe(
    decodeNotice(line),
    Option.map(noticeText),
    Option.flatMap(String.match(COMPLETION_NOTICE)),
    Option.flatMap(Array.get(1)),
    Option.map((agentId) => {
      return AgentIdSchema.make(String.trim(agentId));
    }),
  );
};

/**
 * The agents a transcript shows launched in the background.
 */
const launchedAgents = (transcript: string) => {
  return pipe(
    linesOf(transcript),
    Array.map((line) => {
      return Option.map(decodeLaunch(line), (launch) => {
        return launch.toolUseResult.agentId;
      });
    }),
    Array.getSomes,
  );
};

/**
 * The agents a transcript holds a completion notice of.
 */
const finishedAgents = (transcript: string) => {
  return pipe(linesOf(transcript), Array.map(finishedAgentOf), Array.getSomes);
};

/**
 * The ids of the background agents a transcript shows launched and not yet finished: launched in a tool result with
 * `"status":"async_launched"`, and named by no completion notice since, a `<task-notification>` Claude Code hands the
 * agent as a queued command or a user message. A `<task-id>` anywhere else, such as in a tool result that quotes one,
 * finishes nothing. A stop check waits while any runs and checks again at the next stop.
 */
export const runningBackgroundAgents = (transcript: string): readonly (typeof AgentIdSchema.Type)[] => {
  return Array.dedupe(Array.difference(launchedAgents(transcript), finishedAgents(transcript)));
};
