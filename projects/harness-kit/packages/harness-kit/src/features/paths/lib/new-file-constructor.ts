// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Function } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { NewFileOptionsSchema } from '#src/features/paths/model/new-file-options.ts';

/**
 * The constructor `new-file` (P9): `{ "use": "new-file", "id": "timestamped-migration", "stack": "ruby", "options": {
 * "glob": "db/migrate/*.rb", "nameRegex": "^(\\d{14})_" } }` refuses a new file the glob matches, written with the
 * Write tool or by Bash, whose name carries a timestamp that is not the current UTC time within
 * `timestampWithinMinutes` (15), or no real time at all. A file that exists already is rewritten, not new, and a file
 * whose name git knows is moved or restored, unless `exemptTrackedByGit` is `false`. It fails open: a check that
 * cannot run never blocks a write.
 */
export const NEW_FILE = builtInConstructor({
  decide: ({ newFileRule }, options) => {
    return newFileRule(options);
  },
  failMode: 'open',
  matchers: Function.constant({
    events: ['PreToolUse'],
    tools: ['Bash', 'Write'],
  }),
  name: 'new-file',
  options: NewFileOptionsSchema,
  rules: () => {
    return import('#src/features/paths/lib/new-file-rule.ts');
  },
  timeout: Duration.seconds(5),
});
