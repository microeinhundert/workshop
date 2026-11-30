import { Effect, type Schema } from 'effect';

import type { HookPolicyList } from '#src/features/hook/model/hook-policies.ts';
import { answerTo, editIn, projectPolicies, type ProtectedProject, protectedProject } from '#tests/helpers/protected-project.ts';

/**
 * The manifest trees an ops repository allows edits in.
 */
export const MANIFEST_TREES = ['ayedo/**', 'bum-*/**', 'bases/**', '**/kustomization.yaml', '**/kustomization.yml'];

/**
 * An `allowed-paths` entry for the kustomize stack with the given options besides the manifest trees.
 */
export const manifestEntry = (options: { readonly [name in string]: Schema.Json } = {}) => {
  return {
    id: 'manifest-edits',
    options: {
      allowOnly: MANIFEST_TREES,
      ...options,
    },
    stack: 'kustomize',
    use: 'allowed-paths',
  };
};

/**
 * The files of a stand-in ops repository: its root kustomization, a tree and a source folder outside the trees.
 */
export const OPS_FILES = {
  'ayedo/app.yaml': 'kind: App\n',
  'kustomization.yaml': 'resources: []\n',
  'src/app.rb': 'puts 1\n',
};

/**
 * An ops repository whose configuration allows edits only in the manifest trees.
 */
export const opsProject = (options: { readonly [name in string]: Schema.Json } = {}) => {
  return protectedProject(
    {
      policies: [manifestEntry(options)],
    },
    OPS_FILES,
  );
};

/**
 * Whether the Policies refuse an edit of each of the given files with the given tool, from the given folder.
 */
export const editRefusals = (list: HookPolicyList, cwd: string, { files, tool = 'Edit' }: { readonly files: readonly string[]; readonly tool?: string }) => {
  return Effect.forEach(
    files,
    (file) => {
      return Effect.map(answerTo(list, editIn(cwd, tool, file)), (answer) => {
        return answer !== 'allowed';
      });
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * An ops project and its Policies.
 */
export const opsPolicies = Effect.fnUntraced(function* (options: { readonly [name in string]: Schema.Json } = {}) {
  const project: ProtectedProject = yield* opsProject(options);
  const list = yield* projectPolicies(project);

  return {
    list,
    root: project.root,
  };
});
