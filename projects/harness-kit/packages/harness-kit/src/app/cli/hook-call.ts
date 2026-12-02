import { Option, pipe, Predicate, Schema, String } from 'effect';

import { type HookEvent, HookEventSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';

/**
 * A hook call the bin answers without loading its command line: the event, and the configuration `--config` names, if
 * any.
 */
export interface HookCall {
  readonly config: Option.Option<string>;
  readonly event: HookEvent;
}

/**
 * The flag that names the configuration, as `--config <path>` or `--config=<path>`.
 */
const CONFIG_FLAG = '--config';

/**
 * The same flag with its path in the same word.
 */
const JOINED_CONFIG_FLAG = `${CONFIG_FLAG}=`;

/**
 * Whether a word names a hook event Claude Code has.
 */
const isHookEvent = Schema.is(HookEventSchema);

/**
 * A path `--config` may take: one that is neither empty nor a flag, which the command line would read otherwise.
 */
const configPath = Option.liftPredicate(Predicate.and(String.isNonEmpty, Predicate.not(String.startsWith('-'))));

/**
 * The event of `hook <event>`, when the words are exactly that.
 */
const hookEvent = (words: readonly string[]): Option.Option<HookEvent> => {
  if (!Predicate.isTupleOf(words, 2)) {
    return Option.none();
  }

  const [subcommand, event] = words;

  if (subcommand !== 'hook') {
    return Option.none();
  }

  return Option.liftPredicate(event, isHookEvent);
};

/**
 * The path of `--config=<path>`, when the word is that.
 */
const joinedConfigFlag = (word: string): Option.Option<string> => {
  if (!pipe(word, String.startsWith(JOINED_CONFIG_FLAG))) {
    return Option.none();
  }

  return configPath(pipe(word, String.slice(JOINED_CONFIG_FLAG.length)));
};

/**
 * The path of `--config <path>` or `--config=<path>`, when the words are exactly one of them.
 */
const configFlag = (words: readonly string[]): Option.Option<string> => {
  if (Predicate.isTupleOf(words, 1)) {
    const [word] = words;

    return joinedConfigFlag(word);
  }

  if (!Predicate.isTupleOf(words, 2)) {
    return Option.none();
  }

  const [flag, path] = words;

  if (flag !== CONFIG_FLAG) {
    return Option.none();
  }

  return configPath(path);
};

/**
 * The configuration of the words beside `hook <event>`: none for no words, else the one `--config` names.
 */
const callConfig = (words: readonly string[]): Option.Option<Option.Option<string>> => {
  if (Predicate.isTupleOf(words, 0)) {
    return Option.some(Option.none());
  }

  return Option.map(configFlag(words), Option.some);
};

/**
 * A hook call of the given event words, with the given words beside them.
 */
const callOf = (eventWords: readonly string[], configWords: readonly string[]) => {
  return Option.zipWith(hookEvent(eventWords), callConfig(configWords), (event, config): HookCall => {
    return {
      config,
      event,
    };
  });
};

/**
 * The hook call the command-line arguments are, in one of the forms a hook configuration writes: `hook <event>`, with
 * `--config <path>` (or `--config=<path>`) after the event or before the subcommand. Any other arguments, including a
 * hook call with another flag or a malformed one, are left to the command line, which answers them as before.
 */
export const hookCall = (args: readonly string[]): Option.Option<HookCall> => {
  return Option.orElse(callOf(args.slice(0, 2), args.slice(2)), () => {
    return callOf(args.slice(-2), args.slice(0, -2));
  });
};
