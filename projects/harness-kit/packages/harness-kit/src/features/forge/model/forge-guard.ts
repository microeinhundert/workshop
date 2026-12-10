// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect, Schema } from 'effect';

import { CommandKindSchema } from '#src/features/forge/model/forge-records.ts';

/**
 * The kinds of `CommandKindSchema` that give a verdict on a pull request: `approve` and `merge`.
 */
const VerdictKindSchema = CommandKindSchema.pick(['approve', 'merge']);

/**
 * The options of `forge-guard`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const ForgeGuardOptionsSchema = Schema.Struct({
  refuse: Schema.Array(VerdictKindSchema)
    .annotate({
      description: 'The verdicts no agent may give on a pull request.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(VerdictKindSchema.literals))),
  unreadable: Schema.Literals(['allow', 'refuse'])
    .annotate({
      description: '`refuse` refuses a forge command whose effect cannot be read; `allow` lets it run.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed('refuse'))),
});

/**
 * The decoded options of `forge-guard`.
 */
export type ForgeGuardOptions = typeof ForgeGuardOptionsSchema.Type;
