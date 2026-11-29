import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans `Effect.promise`, which turns a rejection into a defect; Effect documents it for Promises that cannot reject,
 * which no rule can verify. A foreign Promise names its failure through `Effect.tryPromise` instead.
 */
export const noEffectPromise = bannedMembersRule({
  description: 'Disallow Effect.promise; wrap a foreign Promise with Effect.tryPromise and a typed catch.',
  members: ['Effect.promise'],
  message: 'A rejection of this Promise becomes a defect. Use `Effect.tryPromise({ try, catch })` with a tagged failure (or `io(() => …)`), or `catch: Cause.die` where the boundary reports the rejection as a defect.',
  messageId: 'effectPromise',
});
