import { Effect, Schema } from 'effect';

/**
 * The options of `readonly-agents`: `agentTypes`, the agents that only read (`Explore` unless a configuration names
 * others, matched exactly against the payload's `agent_type`, which an `--agent` main thread carries too); `git`, the
 * git subcommands they may not run (`add`, `commit`, `push`); `forgeWrites`, whether a command that writes to the
 * forge, merges or approves is refused too (on unless `false`).
 */
export const ReadonlyAgentOptionsSchema = Schema.Struct({
  agentTypes: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description: "The agents that only read, matched exactly against the payload's `agent_type`.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['Explore']))),
  forgeWrites: Schema.Boolean.annotate({
    description: 'Whether a command that writes to the forge, merges or approves is refused too.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(true))),
  git: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description: 'The git subcommands they may not run.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['add', 'commit', 'push']))),
});

/**
 * The decoded options of `readonly-agents`.
 */
export type ReadonlyAgentOptions = typeof ReadonlyAgentOptionsSchema.Type;
