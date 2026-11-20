import { bannedMembersRule } from '../shared/banned-members.ts';

/**
 * Bans Vitest's spies and global stubs in tests. A test double of a seam the code under test exposes is Effect state
 * (a scripted operation or a layer), and a foreign API is reached through a service or a plain value; a spy patches
 * state the test cannot see and reset only through the test runner.
 */
export const noVitestSpies = bannedMembersRule({
  description: 'Disallow vi.fn, vi.spyOn and vi.stubGlobal; script a test double with Effect state or provide a layer.',
  members: ['vi.fn', 'vi.spyOn', 'vi.stubEnv', 'vi.stubGlobal'],
  message:
    'Do not spy or stub globals with Vitest. Script the double as Effect state (`scriptedOperation`, `scriptedFetch`, `scriptedBucket`) or provide a layer (`Layer.succeed(Service, …)`, `Atom.runtime.addGlobalLayer`).',
  messageId: 'vitestSpy',
});
