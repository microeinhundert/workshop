import { bannedMembersRule } from '../shared/banned-members.ts';

/**
 * Bans providing the test clock or test console again: `it.effect` and `layer(…)` of `@effect/vitest` already run
 * every test with both, and a second instance splits what a test writes from what it reads.
 */
export const noRedundantTestServices = bannedMembersRule({
  description: 'Disallow TestClock.layer and TestConsole.layer, which @effect/vitest already provides.',
  members: ['TestClock.layer', 'TestConsole.layer'],
  message: '`it.effect` and `layer(…)` already provide the test clock and the test console; read them with `TestClock.*` and `TestConsole.*` without providing another instance.',
  messageId: 'redundantTestService',
});
