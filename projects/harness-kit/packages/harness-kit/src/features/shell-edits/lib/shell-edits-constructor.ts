// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { ShellEditsOptionsSchema } from '#src/features/shell-edits/model/shell-edits-options.ts';

/**
 * The constructor `shell-edits`: `{ "use": "shell-edits", "id": "shell-edits" }` marks the working copy before
 * a Bash call and, after it, tells the agent which tracked files the call changed through code (a program of
 * `editors`, such as `python3`, `node` or `sed`, or a redirection onto the file), with the step to edit them
 * with the Edit and Write tools instead. Where the line does not tell what wrote a file, it says that the
 * program may have changed it. It reads what the working copy shows: a file git ignores or does not track (a
 * build's outputs, an install) is never named, nor what a formatter, git or a package manager changed on a
 * line without an editor, or with a stream editor that only filters. It refuses nothing, and fails open.
 */
export const SHELL_EDITS_CONSTRUCTOR = builtInConstructor({
  afterVerdict: ({ shellEditsMark }, _options, entry) => {
    return shellEditsMark(entry);
  },
  decide: ({ shellEditsRule }, options, entry) => {
    return shellEditsRule(options, entry);
  },
  failMode: 'open',
  matchers: Function.constant({
    events: ['PreToolUse', 'PostToolUse'],
    tools: ['Bash'],
  }),
  name: 'shell-edits',
  options: ShellEditsOptionsSchema,
  rules: () => {
    return import('#src/features/shell-edits/lib/shell-edits-rule.ts');
  },
  timeout: Duration.seconds(10),
});
