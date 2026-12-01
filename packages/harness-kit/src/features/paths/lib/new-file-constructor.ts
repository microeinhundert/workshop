import { Duration, Effect, Function, Schema } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { GlobSchema } from '#src/shared/model/glob-match.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The options of `new-file`:
 *
 * - `glob`: the new files it checks, relative to the folder the Policy works in (`db/migrate/*.rb`).
 * - `nameRegex`: the pattern a checked file's name carries its timestamp by, in its first capture group (`^(\d{14})_`);
 *   a name it does not match is not checked.
 * - `timestampWithinMinutes`: how far from the current UTC time the timestamp may lie, either side (15).
 * - `exemptTrackedByGit`: whether a file whose name git already knows, tracked, untracked or in the history of any
 *   branch, is exempt as moved or restored rather than new (`true`).
 * - `hint`: the step that clears a refusal, in place of the kit's own.
 */
const NewFileOptionsSchema = Schema.Struct({
  exemptTrackedByGit: Schema.Boolean.annotate({
    description: 'Whether a file whose name git already knows (tracked, untracked or in the history of any branch) is exempt as moved or restored rather than new.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
  glob: GlobSchema.annotate({
    description: 'The new files it checks, relative to the folder the Policy works in, such as `db/migrate/*.rb`.',
  }),
  hint: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The step that clears a refusal, in place of the kit's own.",
    }),
  ),
  nameRegex: RegExpTextSchema.annotate({
    description: "The pattern a checked file's name carries its timestamp by, in its first capture group, such as `^(\\d{14})_`; a name it does not match is not checked.",
  }),
  timestampWithinMinutes: Schema.Int.check(Schema.isGreaterThan(0))
    .annotate({
      description: 'How far from the current UTC time the timestamp may lie, either side, in minutes.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(15))),
});

/**
 * The decoded options of `new-file`.
 */
export type NewFileOptions = typeof NewFileOptionsSchema.Type;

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
