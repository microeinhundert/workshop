import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans recovering from, tapping or ignoring a whole cause, which also handles defects and interruption as if they were
 * failures. Typed failures are mapped with `Effect.mapError` and observed with `Effect.tapError`, and a foreign crash
 * is reported before `Effect.catchDefect` translates it; `Effect.matchCause*` stays allowed. The boundaries that report
 * every cause are exempt in the lint configuration.
 */
export const noCatchCause = bannedMembersRule({
  description: 'Disallow Effect.catchCause, Effect.tapCause, Effect.ignoreCause and their variants outside the boundaries that report causes.',
  members: ['Effect.catchCause', 'Effect.catchCauseFilter', 'Effect.catchCauseIf', 'Effect.ignoreCause', 'Effect.tapCause', 'Effect.tapCauseFilter', 'Effect.tapCauseIf'],
  message:
    'Catching, tapping or ignoring the whole cause also handles defects and interruption as failures. Map typed failures with `Effect.mapError` and observe them with `Effect.tapError`; to translate a foreign crash, report it to `ErrorReporter` and use `Effect.catchDefect`.',
  messageId: 'catchCause',
});
