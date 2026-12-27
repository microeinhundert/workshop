import { Array, Effect, Function, Option } from 'effect';

import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';

/**
 * The deploy branches of the configured ones and those of the repository's project, when the project resolves; a
 * repository the catalog does not list adds none.
 */
export const deployBranchesWith = Effect.fn('deployBranchesWith')(function* (configured: readonly string[]) {
  const { root } = yield* PolicyRoot;
  const projectResolver = yield* ProjectResolver;

  const project = yield* projectResolver.resolve(root).pipe(Effect.option);

  return Array.appendAll(
    configured,
    Option.match(project, {
      onNone: Function.constant([]),
      onSome: ({ deployBranches }) => {
        return deployBranches;
      },
    }),
  );
});
