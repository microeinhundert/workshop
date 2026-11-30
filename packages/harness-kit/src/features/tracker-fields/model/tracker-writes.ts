import type { Location } from '@studio/shell-syntax';
import { Array, Function, Option, pipe, Predicate, Schema, String } from 'effect';

import type { TrackerCapabilities } from '#src/features/tracker/model/tracker-records.ts';
import { screenedCommands } from '#src/shared/model/screened-commands.ts';

/**
 * At most how many issues one write is checked for.
 */
const MAX_KEYS = 10;

/**
 * A finished tool call as the write detection reads it: the tool, its command (Bash), the issue an MCP tool names and
 * the tool's answer.
 */
export interface FinishedCall {
  readonly command: Option.Option<string>;
  readonly issue: Option.Option<string>;
  readonly response: Option.Option<Schema.Json>;
  readonly tool: string;
}

/**
 * A command line with where it starts, as the write detection reads a Bash call.
 */
interface ShellCall {
  readonly command: string;
  readonly response: Option.Option<Schema.Json>;
  readonly start: Location;
}

/**
 * Reads the issue an MCP tool answered with, such as the one it created.
 */
const decodeAnsweredIssue = Schema.decodeUnknownOption(
  Schema.Struct({
    key: Schema.String,
  }),
);

/**
 * Writes a tool's answer as JSON text.
 */
const encodeAnswer = Schema.encodeOption(Schema.fromJsonString(Schema.Json));

/**
 * Whether a tool name is one of the tracker's MCP write tools: the name itself, or a prefix ending in `*`.
 */
const isWriteTool = (tool: string, capabilities: TrackerCapabilities) => {
  return Array.some(capabilities.mcpWriteTools, (name) => {
    if (pipe(name, String.endsWith('*'))) {
      return pipe(tool, String.startsWith(pipe(name, String.slice(0, -1))));
    }

    return name === tool;
  });
};

/**
 * Whether a command's words, joined, start with a match of one of the patterns: a write behind `sudo`, an assignment, a
 * loop or a command substitution counts, a mention in quoted text, a commit message or backticks does not.
 */
const startsWithAny = (words: readonly string[], patterns: readonly string[]) => {
  const line = Array.join(words, ' ');

  return Array.some(patterns, (pattern) => {
    return new RegExp(`^(?:${pattern})`, 'u').test(line);
  });
};

/**
 * The tracker keys of a text, in order.
 */
const keysIn = (text: string, capabilities: TrackerCapabilities) => {
  const pattern = new RegExp(`(?<![\\w-])(?:${capabilities.keyPattern})(?![\\w])`, 'gu');

  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.map((match) => {
      return match[0];
    }),
  );
};

/**
 * A tool's answer as text: a string as it is, anything else as JSON.
 */
const answerText = (response: Option.Option<Schema.Json>) => {
  return pipe(
    response,
    Option.flatMap((value) => {
      if (Predicate.isString(value)) {
        return Option.some(value);
      }

      return encodeAnswer(value);
    }),
    Option.getOrElse(Function.constant('')),
  );
};

/**
 * The keys a Bash call wrote to: once one of its commands matches a write pattern, the keys the command line names, and,
 * after a command a create pattern matches, those its answer printed.
 */
const shellWrites = (call: ShellCall, capabilities: TrackerCapabilities): readonly string[] => {
  const commands = screenedCommands(call.command, call.start);

  const writes = Array.some(commands, (screened) => {
    return startsWithAny(screened.words, capabilities.cliWritePatterns);
  });

  if (!writes) {
    return [];
  }

  const creates = Array.some(commands, (screened) => {
    return startsWithAny(screened.words, capabilities.createPatterns);
  });

  const printed = Option.liftPredicate(answerText(call.response), Function.constant(creates));

  return [...keysIn(call.command, capabilities), ...keysIn(Option.getOrElse(printed, Function.constant('')), capabilities)];
};

/**
 * The issues an MCP write tool wrote to: the issue its input names and the one its answer names.
 */
const toolWrites = (call: FinishedCall) => {
  const answered = pipe(
    call.response,
    Option.flatMap(decodeAnsweredIssue),
    Option.map((issue) => {
      return issue.key;
    }),
  );

  return [...Option.toArray(call.issue), ...Option.toArray(answered)];
};

/**
 * The issues a finished tool call wrote to, each once and at most ten: an MCP write tool's issue and the issue its
 * answer names, or the issues a Bash command line that writes to the tracker names. Any other call wrote to none.
 */
export const writtenKeys = (call: FinishedCall, start: Location, capabilities: TrackerCapabilities): readonly string[] => {
  const shell = Option.filter(call.command, () => {
    return call.tool === 'Bash';
  });

  if (isWriteTool(call.tool, capabilities)) {
    return pipe(toolWrites(call), Array.dedupe, Array.take(MAX_KEYS));
  }

  const keys = Option.match(shell, {
    onNone: Array.empty<string>,
    onSome: (command) => {
      return shellWrites(
        {
          command,
          response: call.response,
          start,
        },
        capabilities,
      );
    },
  });

  return pipe(keys, Array.dedupe, Array.take(MAX_KEYS));
};
