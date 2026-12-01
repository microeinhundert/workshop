import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';

/**
 * The repository's workflows folder, five folders above this file's folder.
 */
const WORKFLOWS = ['..', '..', '..', '..', '..', '.github', 'workflows'];

/**
 * An action a step uses: a reference to another repository's action, pinned to a full commit, or this repository's own
 * workflow.
 */
const PINNED_ACTION = /^(?:[\w.-]+\/[\w./-]+@[0-9a-f]{40}|\.\/\.github\/workflows\/[\w.-]+\.yml)$/u;

/**
 * Every action or reusable workflow a workflow's jobs and steps use.
 */
const usedActions = (workflow: string) => {
  const actions = Array.map(String.split(workflow, '\n'), (line) => {
    return pipe(
      line,
      String.match(/^\s*(?:- )?uses: (?<action>\S+)/u),
      Option.flatMapNullishOr((match) => {
        return match.groups?.action;
      }),
    );
  });

  return Array.getSomes(actions);
};

/**
 * The text of one job of a workflow, from its key to the next job's.
 */
const job = (workflow: string, name: string) => {
  return pipe(
    workflow,
    String.split(`\n  ${name}:\n`),
    Array.get(1),
    Option.map((rest) => {
      return pipe(rest, String.split(/\n {2}\w[\w-]*:\n/u), Array.headNonEmpty);
    }),
    Option.getOrElse(Function.constant('')),
  );
};

/**
 * The text of a workflow in the repository's workflows folder.
 */
const workflowText = Effect.fnUntraced(function* (name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(import.meta.dirname, ...WORKFLOWS, name));
});

layer(NodeServices.layer)('The harness-kit release workflow', (it) => {
  it.effect('releases on a harness-kit@x.y.z tag, while the Site’s release workflow keeps its v* tags', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const site = yield* workflowText('release.yml');

      assert.include(release, "tags: ['harness-kit@[0-9]+.[0-9]+.[0-9]+*']");
      assert.include(site, "tags: ['v[0-9]+.[0-9]+.[0-9]+*']");
      assert.notInclude(site, 'harness-kit');
    });
  });

  it.effect('verifies the commit with the CI workflow and checks the tag against the package version before it packs', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const pack = job(release, 'package');

      assert.include(job(release, 'verify'), 'uses: ./.github/workflows/ci.yml');
      assert.include(pipe(pack, String.split('npm pack'), Array.headNonEmpty), 'check-release-tag.ts');
      assert.include(pack, 'npm publish --dry-run');
      assert.include(pack, 'git merge-base --is-ancestor "$GITHUB_SHA" origin/main');
    });
  });

  it.effect('publishes and creates the release, with the tarball, only for a pushed tag, with the run’s own token', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const publish = job(release, 'publish');

      assert.include(publish, "if: github.event_name == 'push' && github.ref_type == 'tag'");
      assert.include(publish, 'packages: write');
      assert.match(publish, /NODE_AUTH_TOKEN: \$\{\{ github\.token \}\}/u);
      assert.include(publish, 'registry-url: https://npm.pkg.github.com');
      assert.include(publish, 'gh release create "$TAG" release/*');
      assert.include(publish, '--generate-notes');
      assert.notInclude(job(release, 'package'), 'packages: write');
    });
  });

  it.effect('runs as a dry run, everything but the publish, by hand and on a pull request that changes the kit', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');

      assert.include(release, '\n  workflow_dispatch:\n');
      assert.include(release, '\n  pull_request:\n    paths:\n      - packages/harness-kit/**\n');
      assert.match(job(release, 'package'), /if: \$\{\{ !failure\(\) && !cancelled\(\) \}\}/u);
    });
  });

  it.effect('grants no permission at the top and pins every action it uses to a full commit', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');

      const unpinned = Array.filter(usedActions(release), (action) => {
        return !PINNED_ACTION.test(action);
      });

      assert.include(release, '\npermissions: {}\n');
      assert.isNotEmpty(usedActions(release));
      assert.deepStrictEqual(unpinned, []);
    });
  });
});
