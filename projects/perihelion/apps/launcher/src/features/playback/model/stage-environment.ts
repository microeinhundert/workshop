import { Context, Effect, Function } from 'effect';

/**
 * Gives the variables a Stage of the version is started with, beside those of the Launcher's own environment.
 */
type VariablesOf = (version: string) => Effect.Effect<{ readonly [Name in string]: string }>;

/**
 * What the Stage is started with, nothing unless the program that runs it says otherwise. It is asked for each start,
 * inside the start's trace.
 */
export const StageEnvironment = Context.Reference<VariablesOf>('@microeinhundert/perihelion-launcher/features/playback/model/stage-environment/StageEnvironment', {
  defaultValue: () => {
    return Function.constant(Effect.succeed({}));
  },
});
