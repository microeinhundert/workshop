import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, pipe, String } from 'effect';

import { job, workflowText } from '#tests/helpers/repository-workflows.ts';

layer(NodeServices.layer)('The harness-kit release workflow’s versions and publishing', (it) => {
  it.effect('releases only a version that no harness-kit@ tag names yet, and only while no changeset is pending', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const plan = job(release, 'plan');

      assert.include(plan, "find .changeset -name '*.md' ! -name README.md");
      assert.include(plan, 'git rev-parse --quiet --verify "refs/tags/$tag"');
      assert.include(plan, "require('./projects/harness-kit/packages/harness-kit/package.json').version");
    });
  });

  it.effect('turns pending changesets into a version pull request with the bumped manifest, lockfile and changelog', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const version = job(release, 'version');

      assert.include(version, "if: github.event_name == 'push' && needs.plan.outputs.pending == 'true'");
      assert.include(version, 'npx changeset version');
      assert.include(version, 'npm install --package-lock-only --ignore-scripts');
      assert.include(version, 'git push --force origin HEAD:changeset-release/main');
      assert.include(version, 'pull-requests: write');
      assert.notInclude(job(release, 'publish'), 'pull-requests');
    });
  });

  it.effect('publishes to npm, tags the commit and creates the release, with the tarball, only for a push that releases, from the npm environment', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const publish = job(release, 'publish');

      assert.include(publish, "!failure() && !cancelled() && github.event_name == 'push' && needs.plan.outputs.release == 'true' }}");
      assert.include(publish, 'environment:\n      name: npm');
      assert.include(publish, 'registry-url: https://registry.npmjs.org');
      assert.include(publish, 'gh release create "$TAG" release/*');
      assert.include(publish, '--target "$GITHUB_SHA"');
      assert.notInclude(release, 'npm.pkg.github.com');
      assert.notInclude(release, 'packages: write');
    });
  });

  it.effect('writes the release notes from the version’s entry in the kit’s changelog', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const publish = job(release, 'publish');

      assert.include(publish, 'projects/harness-kit/packages/harness-kit/CHANGELOG.md');
      assert.notInclude(publish, '--generate-notes');
    });
  });

  it.effect('publishes by trusted publishing, with the NPM_TOKEN secret only as the fallback of the first publish, on an npm that can', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const publish = job(release, 'publish');

      assert.include(publish, 'id-token: write');
      assert.match(publish, /NODE_AUTH_TOKEN: \$\{\{ secrets\.NPM_TOKEN \}\}/u);
      assert.include(publish, 'Require an npm that publishes by trusted publishing');
      assert.include(publish, '11.5.1');
      assert.notInclude(job(release, 'package'), 'id-token');
    });
  });

  it.effect('publishes a prerelease under the next dist-tag, so latest stays the newest release', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const publish = job(release, 'publish');

      assert.include(publish, '--tag next');
    });
  });

  it.effect('packs the README written for npm in place of the contributors’ README, whose links lead into the repository', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');
      const pack = job(release, 'package');

      assert.include(pipe(pack, String.split('npm pack'), Array.headNonEmpty), 'cp tooling/pack/npm-readme.md README.md');
    });
  });

  it.effect('names the tarball it publishes by a path npm reads as a file, never as a bare owner/name it would fetch from GitHub', () => {
    return Effect.gen(function* () {
      const release = yield* workflowText('harness-kit-release.yml');

      const tarballs = pipe(
        release,
        String.split('\n'),
        Array.map((line) => {
          return pipe(
            line,
            String.match(/npm publish (?:--dry-run )?"(?<tarball>[^"]+)"/u),
            Option.flatMapNullishOr((match) => {
              return match.groups?.tarball;
            }),
          );
        }),
        Array.getSomes,
      );

      const bare = Array.filter(tarballs, (tarball) => {
        return !/^(?:\.\/|\/|\$RUNNER_TEMP\/)/u.test(tarball);
      });

      assert.lengthOf(tarballs, 2);
      assert.deepStrictEqual(bare, []);
    });
  });
});
