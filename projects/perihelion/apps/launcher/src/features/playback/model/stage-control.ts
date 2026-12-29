import type { ShowStart } from '@microeinhundert/perihelion-remote-control';
import type { VersionStarter } from '@microeinhundert/updates';
import { Context, type Effect, type Stream } from 'effect';

import type { StageCommandFailure } from '#src/features/playback/model/playback-failures.ts';
import type { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * What the person answered to the warning of flashing light.
 */
export interface FlashAnswer {
  readonly areSoftened: boolean;
}

/**
 * Where the Show stands and whether it plays.
 */
export interface Transport {
  readonly isPlaying: boolean;
  readonly seconds: number;
}

/**
 * What the transport does from now on: whether it plays, and the moment of the Show it jumps to first. Without one it
 * stays where it is, in the Opening too; a jump to any moment ends the Opening.
 */
export interface TransportMove {
  readonly isPlaying: boolean;
  readonly seconds?: number;
}

/**
 * Runs the Stage and plays its Show.
 */
interface StageControlPort {
  /**
   * Answers the warning of flashing light, which the Show waits for.
   */
  readonly answerFlashWarning: (answer: FlashAnswer) => Effect.Effect<void, StageCommandFailure>;
  /**
   * What the Stage does, now and from now on.
   */
  readonly changes: Stream.Stream<StageRun>;
  readonly setTransport: (move: TransportMove) => Effect.Effect<void, StageCommandFailure>;
  /**
   * Ends the Opening that plays, so that the Show's first beat comes within a second. In the Show it does nothing.
   */
  readonly skipOpening: Effect.Effect<void, StageCommandFailure>;
  /**
   * Starts a Stage with the starter it is given, and says how the start goes: the Version works once the Stage runs,
   * and has failed where the Stage ends with a fault before that. Where the starter goes on with another Version then,
   * the Stage is starting until that one runs. It does nothing while the Stage is starting or runs, and asks for no
   * starter then. Every other start waits while one is asked for, so what gives it is short.
   */
  readonly start: <Failure>(starter: Effect.Effect<VersionStarter, Failure>) => Effect.Effect<void, Failure>;
  /**
   * Starts the Show from its beginning, with the Opening before it or without. Before the warning of flashing light is
   * answered, it waits for that.
   */
  readonly startShow: (start: ShowStart) => Effect.Effect<void, StageCommandFailure>;
  /**
   * Closes the Stage and waits until its process has ended.
   */
  readonly stop: Effect.Effect<void>;
}

/**
 * Runs the Stage and plays its Show: a layer of it closes the Stage with its scope.
 */
export class StageControl extends Context.Service<StageControl, StageControlPort>()('@microeinhundert/perihelion-launcher/features/playback/model/stage-control/StageControl') {}
