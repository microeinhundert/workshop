import { bannedMembersRule } from '../shared/banned-members.ts';

/**
 * Bans a hand-made atom registry, which nothing disposes. `AtomRegistry.layer` provides a fresh registry and
 * disposes it with the scope it is provided in. Enabled for tests; the page's registry and the server's dehydration
 * own their registries.
 */
export const noUnscopedAtomRegistry = bannedMembersRule({
  description: 'Disallow AtomRegistry.make; provide AtomRegistry.layer, which disposes its registry.',
  members: ['AtomRegistry.make'],
  message: 'Nothing disposes this registry. Provide `AtomRegistry.layer` (for example `Effect.provide(AtomRegistry.layer)`), which disposes it with its scope.',
  messageId: 'unscopedRegistry',
});
