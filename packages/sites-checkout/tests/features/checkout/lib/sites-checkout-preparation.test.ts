import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { prepareSitesCheckout } from '#src/features/checkout/lib/sites-checkout-preparation.ts';
import { fakeCheckout, fakeWorkspace, unhostedCheckout } from '#tests/helpers/fake-workspace.ts';

/**
 * A Site that depends on `@studio/alpha` and develops with `@studio/gamma`.
 */
const SITE_MANIFEST = {
  dependencies: {
    '@studio/alpha': '*',
  },
  devDependencies: {
    '@studio/gamma': '*',
  },
  name: '@studio/site',
  private: true,
};

layer(NodeServices.layer, {
  buildPerTest: true,
})('Sites checkout preparation', (it) => {
  it.effect('points the Site’s workspace dependencies at their copies in vendor/', () => {
    return Effect.gen(function* () {
      const repository = yield* fakeWorkspace;
      const checkout = yield* fakeCheckout(SITE_MANIFEST);

      yield* prepareSitesCheckout(repository, checkout);

      const site = yield* readJson(checkout, 'package.json');
      assert.deepStrictEqual(site, {
        dependencies: {
          '@studio/alpha': 'file:vendor/alpha',
        },
        devDependencies: {
          '@studio/gamma': 'file:vendor/gamma',
        },
        name: '@studio/site',
        private: true,
      });
    });
  });

  it.effect('vendors a runtime dependency of a vendored package beside it, without development dependencies or scripts', () => {
    return Effect.gen(function* () {
      const repository = yield* fakeWorkspace;
      const checkout = yield* fakeCheckout(SITE_MANIFEST);

      yield* prepareSitesCheckout(repository, checkout);

      const alpha = yield* readJson(checkout, 'vendor/alpha/package.json');
      const beta = yield* readJson(checkout, 'vendor/beta/package.json');
      assert.deepStrictEqual(alpha, {
        dependencies: {
          '@studio/beta': 'file:../beta',
        },
        name: '@studio/alpha',
        type: 'module',
      });
      assert.deepStrictEqual(beta, {
        name: '@studio/beta',
      });
    });
  });

  it.effect('writes a lockfile that resolves the vendored packages', () => {
    return Effect.gen(function* () {
      const repository = yield* fakeWorkspace;
      const checkout = yield* fakeCheckout(SITE_MANIFEST);

      yield* prepareSitesCheckout(repository, checkout);

      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const lockfile = yield* fileSystem.readFileString(path.join(checkout, 'package-lock.json'));
      assert.include(lockfile, '"node_modules/@studio/beta"');
      assert.include(lockfile, '"resolved": "vendor/beta"');
    });
  });

  it.effect('reports each vendored package and the prepared checkout', () => {
    return Effect.gen(function* () {
      const repository = yield* fakeWorkspace;
      const checkout = yield* fakeCheckout(SITE_MANIFEST);

      yield* prepareSitesCheckout(repository, checkout);

      const lines = yield* TestConsole.logLines;
      assert.deepStrictEqual(lines, [
        'Vendored @studio/alpha from packages/alpha into vendor/alpha.',
        'Vendored @studio/gamma from packages/gamma into vendor/gamma.',
        'Vendored @studio/beta from packages/beta into vendor/beta.',
        `Prepared ${checkout} for publishing to ChatGPT Sites.`,
      ]);
    });
  });

  it.effect('fails on a workspace dependency that is no workspace package of the repository', () => {
    return Effect.gen(function* () {
      const repository = yield* fakeWorkspace;

      const checkout = yield* fakeCheckout({
        dependencies: {
          '@studio/missing': '*',
        },
        name: '@studio/site',
      });

      const failure = yield* Effect.flip(prepareSitesCheckout(repository, checkout));
      assert.strictEqual(failure.message, '@studio/missing, a dependency of @studio/site, is not a workspace package of the repository.');
    });
  });

  it.effect('fails with a message of its own when the root manifest declares no workspaces', () => {
    return Effect.gen(function* () {
      const repository = yield* fakeWorkspace;
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const checkout = yield* fakeCheckout(SITE_MANIFEST);

      yield* fileSystem.writeFileString(path.join(repository, 'package.json'), '{ "name": "repository" }');

      const failure = yield* Effect.flip(prepareSitesCheckout(repository, checkout));

      assert.strictEqual(failure._tag, 'PreparationFailed');
      assert.include(failure.message, "The repository's root package.json declares no workspaces");
    });
  });

  it.effect('fails on a directory that is no checkout of the apps/site/ subtree', () => {
    return Effect.gen(function* () {
      const repository = yield* fakeWorkspace;
      const checkout = yield* unhostedCheckout(SITE_MANIFEST);

      const failure = yield* Effect.flip(prepareSitesCheckout(repository, checkout));

      assert.strictEqual(failure.message, `${checkout} is not a checkout of the apps/site/ subtree (no .openai/hosting.json).`);
    });
  });
});
