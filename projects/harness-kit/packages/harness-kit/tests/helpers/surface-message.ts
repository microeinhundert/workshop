import { Array, pipe, String } from 'effect';

/**
 * Where the kit lies in the repository, which `HARNESS_KIT_PUBLIC_SURFACE` in the root `harness.config.ts` prefixes to
 * each of its lines.
 */
const KIT_FOLDER = 'projects/harness-kit/packages/harness-kit/';

/**
 * What a failure says when modules the docs reference is generated from are missing in the root configuration's list of
 * the public surface: the list and the file, the line to add for each (the path inside the kit, as the list writes it),
 * and that the file is guarded.
 */
export const uncoveredSurfaceMessage = (modules: readonly string[]) => {
  const lines = Array.map(modules, (module) => {
    return `\`'${pipe(module, String.replace(KIT_FOLDER, ''))}',\``;
  });

  return `the docs reference is generated from modules that \`HARNESS_KIT_PUBLIC_SURFACE\` in the root \`harness.config.ts\` does not list, so the stop reminder would miss a change to them: a person adds, to that list (a guarded file an agent cannot write, so ask for it), the line ${Array.join(lines, ', ')} for each: ${Array.join(modules, ', ')}`;
};
