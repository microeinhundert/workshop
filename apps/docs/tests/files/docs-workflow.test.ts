import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';

/**
 * The workflow that checks and deploys the docs, below the repository's root.
 */
const WORKFLOW = '.github/workflows/docs.yml';

/**
 * The paths a trigger of the workflow lists, from its key (`push:`) to the next blank-free key.
 */
const triggerPaths = (workflow: string, trigger: string) => {
  return pipe(
    workflow,
    String.match(new RegExp(`\\n  ${trigger}:\\n(?<body>(?:    .*\\n)+)`, 'u')),
    Option.flatMapNullishOr((match) => {
      return match.groups?.body;
    }),
    Option.getOrElse(Function.constant('')),
  );
};

/**
 * The text of the workflow.
 */
const workflowText = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return yield* fileSystem.readFileString(path.join(root, WORKFLOW));
});

/**
 * The names of the project folders below `projects/`.
 */
const projectNames = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);
  const entries = yield* fileSystem.readDirectory(path.join(root, 'projects'));

  return entries;
});

layer(NodeServices.layer)('The docs workflow', (it) => {
  it.effect('builds and checks the docs on a push to main that touches the shell, a project or a shared package, or by hand, and never for a pull request', () => {
    return Effect.gen(function* () {
      const workflow = yield* workflowText;
      const paths = triggerPaths(workflow, 'push');

      assert.include(paths, '- apps/docs/**');
      assert.include(paths, '- projects/**');
      assert.include(paths, '- packages/**');
      assert.include(paths, '- GLOSSARY.md');
      assert.include(paths, '- package-lock.json');
      assert.include(paths, '- .github/workflows/docs.yml');
      assert.include(paths, 'branches: [main]');
      assert.include(workflow, '\n  workflow_dispatch:\n');
      assert.notInclude(workflow, 'pull_request');
    });
  });

  it.effect('builds and tests through the task runner for the shell and its dependents, which read the base path, then assembles what they built', () => {
    return Effect.gen(function* () {
      const workflow = yield* workflowText;

      assert.include(workflow, 'npx turbo run build test --filter=...@microeinhundert/docs');
      assert.include(workflow, 'npm run -s assemble --prefix apps/docs --');
    });
  });

  it.effect('reads the base path from the Pages configuration in the job that builds, and requires none for a repository name', () => {
    return Effect.gen(function* () {
      const workflow = yield* workflowText;
      const build = pipe(workflow, String.split('\n  deploy:\n'), Array.headNonEmpty);

      assert.include(build, 'actions/configure-pages@');
      assert.include(build, String.concat('DOCS_BASE_PATH: $', '{{ steps.pages.outputs.base_path }}'));
      assert.notInclude(workflow, 'Require the base path');
    });
  });

  it.effect('names no project of the repository', () => {
    return Effect.gen(function* () {
      const workflow = yield* workflowText;
      const projects = yield* projectNames;

      const named = Array.filter(projects, (project) => {
        return pipe(workflow, String.includes(`projects/${project}`)) || pipe(workflow, String.includes(`${project}-`));
      });

      assert.deepStrictEqual(named, []);
    });
  });

  it.effect('deploys only from main', () => {
    return Effect.gen(function* () {
      const workflow = yield* workflowText;
      const deploy = pipe(workflow, String.split('\n  deploy:\n'), Array.get(1), Option.getOrElse(Function.constant('')));

      assert.include(deploy, "if: github.ref == 'refs/heads/main'");
      assert.include(deploy, 'actions/deploy-pages@');
    });
  });
});
