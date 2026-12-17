import { Array, Function, Option, pipe, Result, Schema, String } from 'effect';

import type { Target } from '#src/features/plugin/model/check-options.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { valueAs } from '#src/shared/model/json-shape.ts';
import { fieldOf, requireString, requireText, type TextRule } from '#src/shared/model/text-field.ts';

/**
 * Where starter prompts are checked: the manifest file and the target of the check.
 */
interface PromptScope {
  readonly file: string;
  readonly target: Target;
}

/**
 * The most starter prompts a listing shows.
 */
const MAX_PROMPTS = 3;

/**
 * The most characters of a starter prompt in a package, and in a submission.
 */
const maxPromptLength = (target: Target) => {
  if (target !== 'submission') {
    return 512;
  }

  return 128;
};

/**
 * An `@` mention of an MCP server or tool, which a submitted prompt must not hold.
 */
const MENTION = /(?:^|\s)@\w/u;

/**
 * A run of whitespace, collapsed when prompts are compared.
 */
const WHITESPACE = /\s+/gu;

/**
 * The value of a listing's `defaultPrompt`: one string or a list.
 */
const promptsOf = valueAs(Schema.Union([Schema.String, Schema.Array(Schema.Json)]));

/**
 * The value of a prompt that is a string, else none.
 */
const promptText = valueAs(Schema.String);

/**
 * The prompts as a list: one string becomes a list of one.
 */
const promptList = (value: Schema.Json): Option.Option<readonly Schema.Json[]> => {
  return Option.map(promptsOf(value), Array.ensure);
};

/**
 * The problems of one starter prompt: its type, then its text.
 */
const promptDiagnostics = (scope: PromptScope, entry: Schema.Json, index: number): readonly Diagnostic[] => {
  const text = requireString(entry, failure('plugin_default_prompt_entry_wrong_type', scope.file, `interface.defaultPrompt[${index}] must be a string`));

  if (Result.isFailure(text)) {
    return [text.failure];
  }

  const rule: TextRule = {
    absent: 'allowed',
    code: 'plugin_default_prompt',
    file: scope.file,
    label: `interface.defaultPrompt[${index}]`,
    lines: 'one',
    maxLength: maxPromptLength(scope.target),
  };

  return pipe(requireText(rule, Option.some(text.success)), Result.getFailure, Option.toArray);
};

/**
 * A prompt as the host compares them: Unicode-normalized, lower case and with collapsed whitespace.
 */
const comparable = (prompt: string) => {
  return pipe(prompt, String.normalize('NFKC'), String.replaceAll(WHITESPACE, ' '), String.trim, String.toLowerCase);
};

/**
 * What a submission adds: no `@` mentions and no two prompts alike.
 */
const submissionDiagnostics = (file: string, prompts: readonly string[]): readonly Diagnostic[] => {
  const mentions = Array.flatMap(prompts, (prompt, index) => {
    if (!MENTION.test(prompt)) {
      return [];
    }

    return [failure('plugin_default_prompt_mention', file, `interface.defaultPrompt[${index}] must not @mention an MCP server or tool`)];
  });

  const duplicates = Array.flatMap(prompts, (prompt, index) => {
    if (!pipe(prompts, Array.take(index), Array.map(comparable), Array.contains(comparable(prompt)))) {
      return [];
    }

    return [failure('plugin_default_prompt_duplicate', file, `interface.defaultPrompt[${index}] repeats an earlier prompt`)];
  });

  return [...mentions, ...duplicates];
};

/**
 * The problem of a list holding more starter prompts than the listing shows.
 */
const countDiagnostics = (file: string, entries: readonly Schema.Json[]): readonly Diagnostic[] => {
  if (entries.length <= MAX_PROMPTS) {
    return [];
  }

  return [failure('plugin_default_prompt_too_many', file, `interface.defaultPrompt must hold at most ${MAX_PROMPTS} prompts, not ${entries.length}`)];
};

/**
 * The problems of a list of starter prompts.
 */
const listDiagnostics = (file: string, target: Target, entries: readonly Schema.Json[]): readonly Diagnostic[] => {
  const count = countDiagnostics(file, entries);

  const each = Array.flatMap(entries, (entry, index) => {
    return promptDiagnostics(
      {
        file,
        target,
      },
      entry,
      index,
    );
  });

  if (target !== 'submission' || Array.isReadonlyArrayNonEmpty(each)) {
    return [...count, ...each];
  }

  return [...count, ...submissionDiagnostics(file, Array.getSomes(Array.map(entries, promptText)))];
};

/**
 * The problems of the listing's starter prompts: a string or a list of at most three one-line strings, and at
 * submission no mentions or repeats.
 */
export const defaultPromptDiagnostics = (file: string, iface: Schema.JsonObject, target: Target): readonly Diagnostic[] => {
  return Option.match(fieldOf(iface, 'defaultPrompt'), {
    onNone: Function.constant([]),
    onSome: (value) => {
      return Option.match(promptList(value), {
        onNone: () => {
          return [failure('plugin_default_prompt_wrong_type', file, 'interface.defaultPrompt must be a string or a list of strings')];
        },
        onSome: (entries) => {
          return listDiagnostics(file, target, entries);
        },
      });
    },
  });
};
