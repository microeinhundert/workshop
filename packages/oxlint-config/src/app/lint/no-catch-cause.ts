import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans recovering from a whole cause, which also swallows defects and interruption. Typed failures are mapped with
 * `Effect.mapError`, and a foreign crash is reported before `Effect.catchDefect` translates it. The HTTP boundary,
 * which reports every cause, is exempt in the lint configuration.
 */
export const noCatchCause = bannedMembersRule({
  description: 'Disallow Effect.catchCause and its variants outside the boundary that reports causes.',
  members: ['Effect.catchCause', 'Effect.catchCauseFilter', 'Effect.catchCauseIf'],
  message: 'Catching the whole cause also swallows defects and interruption. Map typed failures with `Effect.mapError`; to translate a foreign crash, report it to `ErrorReporter` and use `Effect.catchDefect`.',
  messageId: 'catchCause',
});
