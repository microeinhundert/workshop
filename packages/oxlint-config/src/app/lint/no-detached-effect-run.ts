import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans running an effect or a stream without the services of the application runtime: the fiber it starts has no
 * application loggers, error reporters or scheduler. A foreign Promise or stream callback is bridged on the calling
 * fiber's services instead. Every spelling counts: an aliased or namespace import of `effect/Effect` or `effect`, and a
 * function imported by name (`import { runPromise } from 'effect/Effect'`). The browser entry points, which have no application runtime, are exempt in the lint
 * configuration.
 */
export const noDetachedEffectRun = bannedMembersRule({
  description: 'Disallow Effect.run* and Stream.toReadableStream, which run outside the application runtime.',
  members: ['Effect.runCallback', 'Effect.runFork', 'Effect.runPromise', 'Effect.runPromiseExit', 'Effect.runSync', 'Effect.runSyncExit', 'Stream.toReadableStream'],
  message:
    'This runs outside the application runtime, without its loggers, error reporters and scheduler. Capture the calling fiber services with `Effect.context()` and use `Effect.runPromiseWith(services)`, `Effect.runSyncWith(services)` or `Stream.toReadableStreamWith(stream, services)`.',
  messageId: 'detachedRun',
});
