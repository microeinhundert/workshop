import { checkConstructor, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { repositoryAt, type Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Option } from 'effect';

import { declaredUrl, repositoryProblems } from '#src/features/workspace/lib/published-repository.ts';

/**
 * The finding of a root package.json that declares no repository URL, which the published packages repeat.
 */
const ROOT_WITHOUT_URL: Finding = {
  fix: 'Declare `repository` in the root package.json as an object with `type` `git` and the repository URL as `url`.',
  message: 'The root package.json declares no repository URL in `repository`, so the published packages have none to match.',
  subject: 'package.json',
};

/**
 * The findings of every published workspace package (one that is not `private`) whose `repository` is not the shared
 * form, in the order of the workspaces.
 */
const packageFindings = (workspaces: readonly Workspace[], url: string): readonly Finding[] => {
  const fix = `Declare \`repository\` in the package.json as an object with \`type\` \`git\`, \`url\` \`${url}\` (the root package.json's) and \`directory\` the package folder.`;

  return Array.flatMap(
    Array.filter(workspaces, (workspace: Workspace) => {
      return workspace.manifest.private !== true;
    }),
    ({ folder, manifest }: Workspace) => {
      return Array.map(
        repositoryProblems(manifest.repository, {
          folder,
          url,
        }),
        (message): Finding => {
          return {
            fix,
            message,
            subject: folder,
          };
        },
      );
    },
  );
};

/**
 * Builds the `published-repository` Check: every published workspace package (one whose `package.json` is not
 * `private`) declares `repository` as an object with `type` `git`, the root package.json's repository URL and its own
 * folder as `directory`, which npm links to. It reports each package and problem by the package's folder; a root
 * that declares no repository URL is reported once, by `package.json`, and no package is checked.
 */
export const PUBLISHED_REPOSITORY_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const repository = yield* repositoryAt(context.root);

        return Option.match(declaredUrl(repository.manifest.repository), {
          onNone: () => {
            return [ROOT_WITHOUT_URL];
          },
          onSome: (url) => {
            return packageFindings(repository.workspaces, url);
          },
        });
      }),
    };
  },
  name: 'published-repository',
  options: NoOptionsSchema,
});
