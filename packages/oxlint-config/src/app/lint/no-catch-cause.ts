import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans recovering from or ignoring a whole cause (`catchCause*` and `ignoreCause` of `Effect`, `Stream`, `Channel`, `Sink`
 * and `Layer`), which
 * also handles defects and interruption as if they were failures. Typed failures are mapped with `Effect.mapError` and
 * observed with `Effect.tapError`, a foreign crash is reported before `Effect.catchDefect` translates it, and
 * `Effect.matchCause*` stays allowed, as do the `tapCause*` functions: they observe a cause and leave it as it was unless the observer itself fails. The
 * boundaries that report every cause are exempt in the lint configuration.
 */
export const noCatchCause = bannedMembersRule({
  description: 'Disallow catchCause and ignoreCause of Effect, Stream, Channel, Sink and Layer outside the boundaries that report causes.',
  members: [
    'Effect.catchCause',
    'Effect.catchCauseFilter',
    'Effect.catchCauseIf',
    'Effect.ignoreCause',
    'Channel.catchCause',
    'Channel.catchCauseFilter',
    'Channel.catchCauseIf',
    'Channel.ignoreCause',
    'Layer.catchCause',
    'Sink.catchCause',
    'Stream.catchCause',
    'Stream.catchCauseFilter',
    'Stream.catchCauseIf',
    'Stream.ignoreCause',
  ],
  message:
    'Catching or ignoring the whole cause also handles defects and interruption as failures. Map typed failures with `Effect.mapError`; to translate a foreign crash, report it to `ErrorReporter` and use `Effect.catchDefect`. `tapCause` observes a cause and leaves it as it was unless the observer itself fails.',
  messageId: 'catchCause',
});
