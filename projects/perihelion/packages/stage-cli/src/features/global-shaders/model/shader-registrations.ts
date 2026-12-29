import { Array, Option, pipe, Result, String } from 'effect';

import { ShaderSourcesUnusable } from '#src/features/global-shaders/model/global-shader-failures.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * A registration of a global shader in C++, `IMPLEMENT_GLOBAL_SHADER(<type>, "<file>", …)`: its type and its file.
 */
const REGISTRATION = /IMPLEMENT_GLOBAL_SHADER\(\s*(?<type>\w+),\s*"(?<file>[^"]+)"/gu;

/**
 * The folder the engine knows the project's `Shaders/` by.
 */
const VIRTUAL_FOLDER = '/Project/Perihelion/';

/**
 * A global shader as the C++ registers it: the name of its type, and its file as the engine names it.
 */
interface RegisteredShader {
  readonly file: string;
  readonly type: string;
}

/**
 * The global shaders the C++ sources register, in the order they stand there.
 */
const registeredShaders = (sources: readonly string[]): readonly RegisteredShader[] => {
  return Array.flatMap(sources, (source) => {
    return pipe(
      Array.fromIterable(String.matchAll(source, REGISTRATION)),
      Array.map((registration) => {
        return Option.all({
          file: Array.get(registration, 2),
          type: Array.get(registration, 1),
        });
      }),
      Array.getSomes,
    );
  });
};

/**
 * The files of `Shaders/` the engine compiles by themselves (`.usf`) that no shader is registered with.
 */
const unregisteredFiles = (registered: readonly RegisteredShader[], files: readonly string[]) => {
  return Array.filter(files, (name) => {
    return (
      String.endsWith(name, '.usf') &&
      !Array.some(registered, ({ file }) => {
        return file === String.concat(VIRTUAL_FOLDER, name);
      })
    );
  });
};

/**
 * The types of the global shaders the C++ sources register, which a run has to compile. Fails with
 * `ShaderSourcesUnusable` where there is none, and where a `.usf` of the files in `Shaders/` belongs to none, naming
 * it: the engine compiles a file only for the types registered with it, so no run would ever read that one.
 */
export const requireRegisteredShaders = (sources: readonly string[], files: readonly string[]): Result.Result<readonly [string, ...string[]], ShaderSourcesUnusable> => {
  const registered = registeredShaders(sources);

  const types = Array.map(registered, ({ type }) => {
    return type;
  });

  if (!Array.isReadonlyArrayNonEmpty(types)) {
    return Result.fail(
      ShaderSourcesUnusable.make({
        message: 'No C++ source in Source/ registers a global shader with IMPLEMENT_GLOBAL_SHADER.',
      }),
    );
  }

  const unregistered = unregisteredFiles(registered, files);

  if (!Array.isReadonlyArrayNonEmpty(unregistered)) {
    return Result.succeed(types);
  }

  return Result.fail(
    ShaderSourcesUnusable.make({
      message: `No C++ source registers ${spokenList(unregistered, 'or')} of Shaders/ with IMPLEMENT_GLOBAL_SHADER, so the engine never compiles it: register it, or make it a .ush that others include.`,
    }),
  );
};
