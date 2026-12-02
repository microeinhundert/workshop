import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans `Effect.fromResult`, which lifts a `Result` already evaluated, for a package with a helper of its own that lifts
 * pure, fallible logic lazily on each run (the Site's `domain(() => …)`): such a package enables the rule and exempts its
 * helper.
 */
export const noEffectFromResult = bannedMembersRule({
  description: 'Disallow Effect.fromResult; lift a Result with domain(() => …).',
  members: ['Effect.fromResult'],
  message: 'Lift a `Result` into an Effect with `domain(() => …)` of `#src/shared/lib/domain-effect.ts`, which evaluates it lazily on each run.',
  messageId: 'effectFromResult',
});
