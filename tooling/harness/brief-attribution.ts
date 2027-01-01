// oxlint-disable eslint/no-restricted-imports -- by path, as harness.config.ts says.

import { DecisionSchema, type HookInput, HookInputSchema } from '@microeinhundert/harness-kit';
import { Array, Effect, Function, Option, pipe, Predicate, Record, type Schema } from '@microeinhundert/harness-kit/effect';

import { ALLOW, firstCapture } from './bash-calls.ts';

/**
 * An attribution line, as its one capture: the key `Co-Authored-By:` in any case, then a name and an address in angle
 * brackets. The name may be wrapped over a line break, as a brief's prose is, but holds no backtick and no empty line:
 * a key in backticks of its own, or one in an earlier paragraph than an address, is only spoken of. The name's length
 * is bounded so that the search's time grows with the text's length and not its square.
 */
const ATTRIBUTION = /(co-authored-by:(?:[^\n<>`]|\n(?!\s*\n)){1,100}<[^\s<>@]+@[^\s<>@]+>)/iu;

/**
 * Whether a JSON value is a list. A copy of the guard of `@microeinhundert/effect-kit`, as is {@link isJsonObject}: a
 * module of the configuration imports the kit's published entries alone, which do not hold them, since an import of
 * effect-kit would load a second Effect beside the kit's own on every hook call.
 */
const isJsonArray = (value: Schema.Json): value is Schema.JsonArray => {
  return Array.isArray(value);
};

/**
 * Whether a JSON value is an object, not a list or `null`.
 */
const isJsonObject = (value: Schema.Json): value is Schema.JsonObject => {
  return Predicate.isObject(value);
};

/**
 * Every text in a JSON value, however deep it lies.
 */
const textsIn = (value: Schema.Json): readonly string[] => {
  if (Predicate.isString(value)) {
    return Array.of(value);
  }

  if (isJsonArray(value)) {
    return Array.flatMap(value, textsIn);
  }

  if (isJsonObject(value)) {
    return Array.flatMap(Record.values(value), textsIn);
  }

  return Array.empty<string>();
};

/**
 * Every text of a tool call's input. Each tool that hands work out names its brief in its
 * own way (`prompt`, `message`, `script`, `remaining_plan`) and has more texts beside it,
 * some within an object (the `args` of a workflow), so no field is left unread.
 */
const inputTexts = (input: HookInput) => {
  if (!HookInputSchema.guards.PreToolUse(input)) {
    return Array.empty<string>();
  }

  return textsIn(input.toolInput.raw);
};

/**
 * The refusal of a hand-off that gives an attribution line, which quotes the line.
 */
const attributionRefusal = (line: string) => {
  return DecisionSchema.cases.Deny.make({
    fix: 'Take the line out and send the text again: each agent and session ends its commits with its own (docs/agents/delegation.md). A text about the line names its key alone.',
    reason: `This text gives an agent or a session an attribution line (\`${line}\`), and it uses the line it is given, so its commits would name a co-author that did not write them.`,
  });
};

/**
 * Refuses a hand-off to an agent or a session, a start or a message, whose text gives it an attribution line: one told
 * to use a line does, whatever model it runs on. Every other hand-off passes. Out of its reach is what the call only
 * points at: a workflow's script given by its path or name, and a file or an issue a brief names.
 */
export const briefAttributionDecision = (input: HookInput) => {
  return pipe(
    inputTexts(input),
    Array.findFirst((text) => {
      return firstCapture(text, ATTRIBUTION);
    }),
    Option.map(attributionRefusal),
    Option.getOrElse(Function.constant(ALLOW)),
    Effect.succeed,
  );
};
