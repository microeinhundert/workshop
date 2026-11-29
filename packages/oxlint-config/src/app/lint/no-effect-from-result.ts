import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans `Effect.fromResult`, which lifts a `Result` already evaluated; the Site lifts pure, fallible logic with
 * `domain(() => …)`, which evaluates it lazily on each run. The Site enables the rule; `domain` itself is exempt.
 */
export const noEffectFromResult = bannedMembersRule({
  description: 'Disallow Effect.fromResult; lift a Result with domain(() => …).',
  members: ['Effect.fromResult'],
  message: 'Lift a `Result` into an Effect with `domain(() => …)` of `#src/shared/lib/domain-effect.ts`, which evaluates it lazily on each run.',
  messageId: 'effectFromResult',
});
