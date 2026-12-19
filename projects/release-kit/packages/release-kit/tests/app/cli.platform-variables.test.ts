import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Config, Effect, FileSystem, Layer, Path, Ref } from 'effect';
import { HttpServer } from 'effect/http';
import { ChildProcessSpawner } from 'effect/process';

import { CASE_TIMEOUT, planIn } from '#tests/helpers/bin-plan.ts';
import { refusingGitHubApi } from '#tests/helpers/refusing-github-api.ts';
import { configModuleText, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

// A live clock, since a run is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('release-kit bin, platform variables', (it) => {
  it.effect(
    'reads a platform variable set but empty as unset, takes the token from gh, and plans against a stand-in GitHub',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const fileSystem = yield* FileSystem.FileSystem;
        const module = yield* configModuleText(VALID_CONFIG);
        const searchPath = yield* Config.String('PATH');
        const authorizations = yield* Ref.make<readonly string[]>([]);
        const api = yield* Layer.build(refusingGitHubApi(authorizations));
        const origin = yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(api));

        // A `gh` that prints a token, first on PATH, so the machine's own `gh` and login are never asked.
        const stub = yield* temporaryDirectory({
          gh: '#!/bin/sh\necho stub-token\n',
        });

        yield* fileSystem.chmod(path.join(stub, 'gh'), 0o755);

        const run = yield* planIn(module, false, {
          env: {
            GITHUB_ACTIONS: '',
            GITHUB_API_URL: origin,
            GITHUB_OUTPUT: '',
            GITHUB_STEP_SUMMARY: '',
            GITHUB_TOKEN: '',
            npm_config_registry: '',
            PATH: `${stub}:${searchPath}`,
          },
        });

        const seen = yield* Ref.get(authorizations);

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
        assert.include(run.stdout, '"project":"widgets"');
        assert.isTrue(Array.isReadonlyArrayNonEmpty(seen));
        assert.deepStrictEqual(Array.dedupe(seen), ['Bearer stub-token']);
      });
    },
    CASE_TIMEOUT,
  );
});
