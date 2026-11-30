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
 * Reads a transcript line as a background agent's launch, if it is one.
 */
const decodeLaunch = Schema.decodeUnknownOption(Schema.fromJsonString(LaunchSchema));

/**
 * The tag a background agent's completion notice names the agent with.
 */
const FINISHED_TAG = /<task-id>([^<]+)<\/task-id>/gu;

/**
 * The agents a transcript shows launched in the background.
 */
const launchedAgents = (transcript: string) => {
  return pipe(
    transcript,
    String.split('\n'),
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
  return pipe(
    transcript,
    String.matchAll(FINISHED_TAG),
    Array.fromIterable,
    Array.map((match) => {
      return Option.map(Array.get(match, 1), (agentId) => {
        return AgentIdSchema.make(agentId);
      });
    }),
    Array.getSomes,
  );
};

/**
 * The ids of the background agents a transcript shows launched and not yet finished: launched in a tool result with
 * `"status":"async_launched"`, and named by no `<task-id>` tag of a completion notice since. A stop check waits while
 * any runs and checks again at the next stop.
 */
export const runningBackgroundAgents = (transcript: string): readonly (typeof AgentIdSchema.Type)[] => {
  return Array.dedupe(Array.difference(launchedAgents(transcript), finishedAgents(transcript)));
};
