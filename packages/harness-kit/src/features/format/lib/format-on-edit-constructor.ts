import { Array, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { FORMAT_TIMEOUT, FormatOnEditOptionsSchema, formatTimeout } from '#src/features/format/model/formatter.ts';

/**
 * The editing tools whose file the Policy formats.
 */
const EDIT_TOOLS = ['Edit', 'MultiEdit', 'Write'];

/**
 * The constructor `format-on-edit` (P10): `{ "use": "format-on-edit", "id": "format", "options": { "formatters": [{
 * "preset": "standardrb" }, { "preset": "rubocop" }, { "glob": "**\/*.ts", "run": ["node_modules/.bin/prettier",
 * "--write", "{file}"] }] } }` runs, after an `Edit`, `MultiEdit` or `Write`, the first formatter that takes the edited
 * file, on that one file and only inside the folder the Policy works in (`format-on-edit-rule.ts`). It never blocks: it
 * allows every call, and a formatter that is missing, fails to start or outlasts its deadline leaves a note on standard
 * error. Its timeout covers the deadline its options give. It fails open, and no change of its options loosens a
 * guardrail, since it guards nothing.
 */
export const FORMAT_ON_EDIT = builtInConstructor({
  afterVerdict: ({ formatOnEditRule }, options) => {
    return formatOnEditRule(options);
  },
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  matchers: Function.constant({
    events: ['PostToolUse'],
    tools: EDIT_TOOLS,
  }),
  name: PolicyConstructorNameSchema.make('format-on-edit'),
  options: FormatOnEditOptionsSchema,
  rules: () => {
    return import('#src/features/format/lib/format-on-edit-rule.ts');
  },
  timeout: FORMAT_TIMEOUT,
  timeoutOf: formatTimeout,
});
