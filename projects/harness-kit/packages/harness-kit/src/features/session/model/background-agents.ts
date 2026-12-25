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
 * The id of a background agent.
 */
export type AgentId = typeof AgentIdSchema.Type;

/**
 * Reads a transcript line as a background agent's launch, if it is one.
 */
const decodeLaunch = Schema.decodeOption(Schema.fromJsonString(LaunchSchema));

/**
 * Reads a transcript line as a notice the agent was handed, if it is one.
 */
const decodeNotice = Schema.decodeOption(Schema.fromJsonString(NoticeSchema));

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
 * Whether a notice line is one Claude Code queued for the agent.
 */
const isQueuedNotice = Schema.is(QueuedNoticeSchema);

/**
 * The text of a notice line.
 */
const noticeText = (notice: typeof NoticeSchema.Type) => {
  if (isQueuedNotice(notice)) {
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
 * The text every launch line holds, by which a line is told from the many that are none before it is decoded.
 */
const LAUNCH_MARK = 'async_launched';

/**
 * The text every completion notice holds, by which a line is told from the many that are none before it is decoded.
 */
const NOTICE_MARK = 'task-notification';

/**
 * The agent a transcript line shows launched in the background, if it is a launch.
 */
const launchedAgentOf = (line: string) => {
  return Option.map(decodeLaunch(line), (launch) => {
    return launch.toolUseResult.agentId;
  });
};

/**
 * The agents the lines that hold the mark name, each line decoded with `agentOf`: a transcript is mostly lines that
 * hold neither mark, which are never parsed.
 */
const agentsOf = (lines: readonly string[], mark: string, agentOf: (line: string) => Option.Option<AgentId>) => {
  return Array.flatMap(lines, (line) => {
    if (!pipe(line, String.includes(mark))) {
      return Array.empty<AgentId>();
    }

    return Option.toArray(agentOf(line));
  });
};

/**
 * The ids of the background agents a transcript shows launched and not yet finished: launched in a tool result with
 * `"status":"async_launched"`, and named by no completion notice since, a `<task-notification>` Claude Code hands the
 * agent as a queued command or a user message. A `<task-id>` anywhere else, such as in a tool result that quotes one,
 * finishes nothing. A stop check waits while any runs and checks again at the next stop.
 */
export const runningBackgroundAgents = (transcript: string): readonly AgentId[] => {
  const lines = linesOf(transcript);

  return Array.dedupe(Array.difference(agentsOf(lines, LAUNCH_MARK, launchedAgentOf), agentsOf(lines, NOTICE_MARK, finishedAgentOf)));
};
