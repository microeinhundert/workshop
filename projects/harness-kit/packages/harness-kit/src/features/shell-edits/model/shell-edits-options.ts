// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect, Schema } from 'effect';

/**
 * The programs that edit a file through code the agent wrote on the line or in a script:
 * interpreters, stream editors and the programs a pipe ends in to write a file, `tee` and `sponge`.
 * A formatter, git, a package manager or a build is none of them: what they write is meant.
 */
const DEFAULT_EDITORS = ['awk', 'deno', 'gawk', 'gsed', 'node', 'perl', 'php', 'python', 'python3', 'ruby', 'sed', 'sponge', 'tee'];

/**
 * The options of `shell-edits`, as a configuration writes them. Each option's meaning and
 * default are on the option itself, its `description` annotation and decoding default,
 * which the reference (`optionsReference`) and the docs site's option tables render.
 */
export const ShellEditsOptionsSchema = Schema.Struct({
  editors: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description:
        'The programs, by their name without a folder, that make every tracked file a Bash call changed count as edited through code when the line runs one; a formatter, git, a package manager or a build stays off the list, since what they write is meant. A stream editor that only filters (`sed` or `awk` without an in-place option, `perl` or `ruby` run over each line with `-n` or `-p` and without `-i`) does not count, unless the line also writes into a file and moves or copies that one onto a changed file, and `tee`, `sponge` and a stream editor in place (`sed -i`) count for the files they are given alone. Where the line does not tell what wrote a file, the note names the first of these programs on the line that can have written it, and says that it may have changed the file. A redirection (`>`, `>>`) onto a tracked file counts whatever the line runs.',
      examples: [['python3', 'node', 'sed', 'perl']],
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_EDITORS))),
  hint: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The step the note gives, in place of the kit's own, also where it says that an editor may have changed the files.",
      examples: ['Edit files with the Edit and Write tools, so the formatter and the review see the change.'],
    }),
  ),
});

/**
 * The decoded options of `shell-edits`.
 */
export type ShellEditsOptions = typeof ShellEditsOptionsSchema.Type;
