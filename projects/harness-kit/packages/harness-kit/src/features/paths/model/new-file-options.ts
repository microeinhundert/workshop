// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect, Schema } from 'effect';

import { GlobSchema } from '#src/shared/model/glob-match.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The options of `new-file`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const NewFileOptionsSchema = Schema.Struct({
  exemptTrackedByGit: Schema.Boolean.annotate({
    description: 'Whether a file whose name git already knows (tracked, untracked or in the history of any branch) is exempt as moved or restored rather than new.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
  glob: GlobSchema.annotate({
    description: 'The new files it checks, relative to the folder the Policy works in, such as `db/migrate/*.rb`.',
    examples: ['db/migrate/*.rb'],
  }),
  hint: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The step that clears a refusal, in place of the kit's own.",
      examples: ['Name the migration with the current UTC time, such as 20261130140500_add_orders.rb.'],
    }),
  ),
  nameRegex: RegExpTextSchema.annotate({
    description: "The pattern a checked file's name carries its timestamp by, in its first capture group, such as `^(\\d{14})_`; a name it does not match is not checked.",
    examples: [RegExpTextSchema.make('^(\\d{14})_')],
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
