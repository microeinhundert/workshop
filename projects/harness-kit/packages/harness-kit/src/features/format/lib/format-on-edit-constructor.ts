// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { FORMAT_TIMEOUT, FormatOnEditOptionsSchema, formatTimeout } from '#src/features/format/model/format-on-edit-options.ts';
import { TEXT_EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';

/**
 * The constructor `format-on-edit` (P10): `{ "use": "format-on-edit", "id": "format", "options": { "formatters": [{
 * "preset": "standardrb" }, { "preset": "rubocop" }, { "glob": "**\/*.ts", "run": ["node_modules/.bin/prettier",
 * "--write", "{file}"] }] } }` runs, after an `Edit`, `MultiEdit` or `Write`, the first formatter that takes the edited
 * file, on that one file and only inside the folder the Policy works in (`format-on-edit-rule.ts`). It never blocks: it
 * allows every call. A formatter that exits with a code other than 0 leaves a note for the agent in the call's answer,
 * as one that is missing does once in a session; one that fails to start or outlasts its deadline leaves a note on
 * standard error, which only Claude Code's debug log holds. With `shellWrites: true` it also formats the files a `Bash`
 * call writes: it marks the working copy before the call and formats what is new or newer after it. Its timeout covers
 * the deadline its options give. It fails open, and no change of its options loosens a guardrail, since it guards
 * nothing.
 */
export const FORMAT_ON_EDIT = builtInConstructor({
  afterVerdict: ({ formatOnEditRule }, options, entry) => {
    return formatOnEditRule(options, entry);
  },
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  matchers: (options) => {
    if (options.shellWrites) {
      return {
        events: ['PreToolUse', 'PostToolUse'],
        tools: [...TEXT_EDITING_TOOLS, 'Bash'],
      };
    }

    return {
      events: ['PostToolUse'],
      tools: TEXT_EDITING_TOOLS,
    };
  },
  name: 'format-on-edit',
  options: FormatOnEditOptionsSchema,
  rules: () => {
    return import('#src/features/format/lib/format-on-edit-rule.ts');
  },
  timeout: FORMAT_TIMEOUT,
  timeoutOf: formatTimeout,
});
