import type { LanguageRegistration } from 'shiki';

/**
 * The name of the code block language for what harness-kit writes: the message the agent reads when a call is
 * refused, asked or given context, and what the command line prints (`explain`, `config check`, a gate).
 */
export const HARNESS_LANGUAGE = 'harness';

/**
 * The grammar of harness-kit's messages for Shiki: the refusal and its words in the colour of a keyword, the fix in the
 * colour of a tag, code the message quotes as a string, the hook event `explain` names as a function, a Policy's id
 * as a variable, timings and notes as comments. Each scope is one the bundled themes colour in light and dark.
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
      },
      match: '^(-) ([\\w-]+)',
    },
    {
      match: '\\b(?:is refused|denies|refuses|failed|exited [1-9]\\d*|did not pass|is invalid)\\b',
      name: 'keyword.control.refusal.harness',
    },
    {
      match: '\\b(?:asks|cannot tell)\\b',
      name: 'entity.name.function.ask.harness',
    },
    {
      match: '\\b(?:allows|passes|loads|started)\\b',
      name: 'entity.name.tag.allow.harness',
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
