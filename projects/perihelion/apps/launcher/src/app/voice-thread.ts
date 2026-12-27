import { NodeRuntime, NodeWorkerRunner } from '@effect/platform-node';
import { Effect } from 'effect';

import { voiceProgram } from '#src/features/announcement/lib/voice-program.ts';

/**
 * The thread the voice of the Opening speaks in, which the Launcher starts for each announcement it makes.
 */
voiceProgram.pipe(Effect.provide(NodeWorkerRunner.layer), NodeRuntime.runMain());
