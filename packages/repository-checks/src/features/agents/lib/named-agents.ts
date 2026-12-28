import { Array, Option, pipe, String } from 'effect';

import { linksAsText } from '#src/features/agents/lib/instruction-sentences.ts';

/**
 * A name the prose itself calls an agent: a backticked one before "agent" or "subagent", or the one `--agent` starts.
 */
const CALLED_AGENT = /`([a-z][a-z\d-]*)` (?:sub)?agents?\b|--agent ([a-z][a-z\d-]*)/gu;

/**
 * The backticked names that stand where work is handed over ("through a", "for a", "run the", "reviewed by", "goes
 * to"), or in the parenthesis that lists agents. A name before a noun ("by the `wrangler` skill") is that noun's.
 */
const HANDED_WORK =
  /(?:\b(?:by|for|on|run|through|to)\s(?:an?|another|that|the)\s|\b(?:audited|reviewed)\sby\s|\bgoes\sto\s|\bagents?\b[^.()`]*\()(`[^`]+`(?:(?:,\s(?:and\s|or\s)?|\s(?:and|or)\s)(?:(?:an?|the)\s)?`[^`]+`)*)(?!(?:,\s(?:and\s|or\s)?|\s(?:and|or)\s)(?:(?:an?|the)\s)?`)(?='s|[,.;:)!?]|$|\s\(|\s(?:after|and|as|at|before|for|in|instead|on|once|or|scoped|so|that|the|then|to|when|where|which|while|who|with)\b)/giu;

/**
 * A backticked name that does the work of an agent.
 */
const DOES_WORK = /\b(?:an?|each|the)\s(`[^`]+`)\s(?:answers|audits|builds|does|has no|maps|reads|reviews|takes|writes)\b/giu;

/**
 * A backticked name that says what its bearer does, as the name of every agent here does: `worker`, `effect-auditor`.
 */
const DOER = /`((?:[a-z][a-z\d]*-)*[a-z]+(?:er|or))`/gu;

/**
 * The words of that form that the instructions use for a part of code.
 */
const CODE_WORDS: readonly string[] = ['anchor', 'error', 'filter', 'fixer', 'identifier', 'layer', 'loader', 'number', 'parameter', 'placeholder'];

/**
 * What the group of each match of a pattern holds, of its two groups the one that matched.
 */
const groups = (text: string, pattern: RegExp): readonly string[] => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match[1] ?? match[2]));
    }),
  );
};

/**
 * The names of doers in a stretch of prose, without the words for code.
 */
const doers = (text: string): readonly string[] => {
  return Array.difference(groups(text, DOER), CODE_WORDS);
};

/**
 * The agents a line of prose names. A backticked word is an agent's name where the prose calls it an agent, or where it
 * both has the form of one, a doer, and stands in an agent's place: work is handed to it, or it does the work.
 */
export const namedAgents = (line: string): readonly string[] => {
  const text = linksAsText(line);

  return Array.dedupe([...groups(text, CALLED_AGENT), ...Array.flatMap(groups(text, HANDED_WORK), doers), ...Array.flatMap(groups(text, DOES_WORK), doers)]);
};
