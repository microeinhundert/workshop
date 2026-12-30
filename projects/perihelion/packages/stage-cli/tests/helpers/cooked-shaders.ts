import { Array, type Effect, Option, pipe, String } from 'effect';
import type { ChildProcess } from 'effect/process';

import { argumentsOf, withWrittenFiles, type WrittenFile } from '#tests/helpers/stand-in-project.ts';

/**
 * The part of a cooked file of global shaders that names the types whose shaders it holds, each as the engine writes a
 * text: its length with the closing zero in four bytes, its letters, the zero.
 */
export const cookedText = (types: readonly string[]) => {
  return pipe(
    Array.map(types, (type) => {
      return `${String.String.fromCodePoint(type.length + 1)}\0\0\0${type}\0\u0001\u0002`;
    }),
    Array.join('code'),
  );
};

/**
 * The cooked file of a run of the commandlet, below the `Saved` beside its project; none for another run.
 */
const cookedFileOf = (command: ChildProcess.Command): readonly WrittenFile[] => {
  const args = argumentsOf(command);

  if (!Array.contains(args, '-run=CookGlobalShaders')) {
    return [];
  }

  return pipe(
    Array.head(args),
    Option.map((project): WrittenFile => {
      return [String.replace(project, /[^/]+$/u, 'Saved/CookGlobalShaders/Mac/Engine'), 'GlobalShaderCache-METAL_SM6.bin'];
    }),
    Option.toArray,
  );
};

/**
 * Runs an effect whose engine cooks global shaders of the given types, as the
 * commandlet does before it ends; for an effect run under `withScriptedProcesses`.
 */
export const withCookedShaders = (types: readonly string[]) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return withWrittenFiles(effect, {
      filesOf: cookedFileOf,
      text: cookedText(types),
    });
  };
};
