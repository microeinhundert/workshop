// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect, Schema } from 'effect';

/**
 * The options of `readonly-agents`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const ReadonlyAgentOptionsSchema = Schema.Struct({
  agentTypes: Schema.Array(
    Schema.NonEmptyString.annotate({
      examples: ['Explore'],
    }),
  )
    .annotate({
      description: "The agents that only read, matched exactly against the payload's `agent_type`.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['Explore']))),
  forgeWrites: Schema.Boolean.annotate({
    description: 'Whether a command that writes to the forge, merges or approves is refused too.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
  git: Schema.Array(
    Schema.NonEmptyString.annotate({
      examples: ['push'],
    }),
  )
    .annotate({
      description: 'The git subcommands they may not run.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['add', 'commit', 'push']))),
});

/**
 * The decoded options of `readonly-agents`.
 */
export type ReadonlyAgentOptions = typeof ReadonlyAgentOptionsSchema.Type;
