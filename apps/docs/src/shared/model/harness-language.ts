import type { LanguageRegistration } from 'shiki';

/**
 * The name of the code block language for what harness-kit writes: the message the agent reads when a call is
 * refused, asked or given context, and what the command line prints (`explain`, `config check`, a gate).
 */
export const HARNESS_LANGUAGE = 'harness';

/**
 * The grammar of harness-kit's messages for Shiki: the refusal and its words in the colour of a keyword, the fix in the
 * colour of a tag, code the message quotes as a string, the hook event `explain` names as a function, and on each of
 * its lines a Policy's id as a variable with its Decision (denies red, asks purple, allows green), timings and notes as
 * comments. Each scope is one the bundled themes colour in light and dark.
 */
export const HARNESS_GRAMMAR: LanguageRegistration = {
  name: HARNESS_LANGUAGE,
  patterns: [
    {
      captures: {
        '1': {
          name: 'keyword.control.refusal.harness',
        },
      },
      match: '^(Blocked(?: by [^:]+)?:|Override:)',
    },
    {
      captures: {
        '1': {
          name: 'entity.name.tag.fix.harness',
        },
      },
      match: '^(Fix:)',
    },
    {
      captures: {
        '1': {
          name: 'entity.name.function.event.harness',
        },
      },
      match: '^((?:PreToolUse|PostToolUse|UserPromptSubmit|SessionStart|Stop|SubagentStop)(?: of \\S+)?)',
    },
    {
      captures: {
        '1': {
          name: 'punctuation.definition.list.harness',
        },
        '2': {
          name: 'variable.other.policy.harness',
        },
        '3': {
          name: 'keyword.control.refusal.harness',
        },
        '4': {
          name: 'entity.name.function.ask.harness',
        },
        '5': {
          name: 'entity.name.tag.allow.harness',
        },
      },
      match: '^(-) ([\\w-]+)(?: (?:(denies|blocks the stop)|(asks|adds context)|(allows)))?',
    },
    {
      match: '\\b(?:is refused|is invalid|failed|did not pass|exited [1-9]\\d*)\\b',
      name: 'keyword.control.refusal.harness',
    },
    {
      match: '\\bcannot tell\\b',
      name: 'entity.name.function.ask.harness',
    },
    {
      match: '`[^`\\n]+`',
      name: 'string.quoted.other.code.harness',
    },
    {
      match: '\\(\\d+(?:\\.\\d+)? ms\\)|^…$',
      name: 'comment.timing.harness',
    },
    {
      match: '^harness-kit gate:',
      name: 'comment.line.gate.harness',
    },
  ],
  repository: {},
  scopeName: 'source.harness',
};
