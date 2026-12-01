import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Function, Option, pipe, String } from 'effect';

/**
 * The workflow that checks and deploys the site, from this package's folder.
 */
const WORKFLOW = '../../.github/workflows/docs.yml';

/**
 * The paths a trigger of the workflow lists, from its key (`push:`, `pull_request:`) to the next blank-free key.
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

layer(NodeServices.layer)('The docs workflow', (it) => {
  it.effect('builds and checks the site on every pull request and push that touches harness-kit, shell-syntax or the site', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const workflow = yield* fileSystem.readFileString(WORKFLOW);

      Array.forEach(['push', 'pull_request'], (trigger) => {
        const paths = triggerPaths(workflow, trigger);

        assert.include(paths, '- packages/harness-kit/**', trigger);
        assert.include(paths, '- packages/shell-syntax/**', trigger);
        assert.include(paths, '- apps/docs/**', trigger);
      });

      assert.include(triggerPaths(workflow, 'push'), 'branches: [main]');
      assert.include(workflow, 'npx turbo run build test lint typecheck fmt:check --filter=@studio/docs');
    });
  });

  it.effect('deploys only a push to main', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const workflow = yield* fileSystem.readFileString(WORKFLOW);
      const deploy = pipe(workflow, String.split('\n  deploy:\n'), Array.get(1), Option.getOrElse(Function.constant('')));

      assert.include(deploy, "if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'");
      assert.include(deploy, 'actions/deploy-pages@');
    });
  });
});
