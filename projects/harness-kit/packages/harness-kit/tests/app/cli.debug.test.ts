import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';

import { SessionState } from '#src/features/session/api/session-state.ts';
import { hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinDebugIn } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('Bundled bin debug log', (it) => {
  it.effect('writes the debug log into the session state under .git, keeping it off standard error', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        '.git/HEAD': 'ref: refs/heads/main\n',
        'harness.config.ts': NO_PUSH_CONFIG,
      });

      const call = {
        ...preToolUse('git push origin main'),
        cwd: root,
      };

      const run = yield* runBundledBinDebugIn(root, ['hook', 'PreToolUse'], hookPayloadOf(call));

      const sessionState = yield* SessionState;

      const environment = withEnvironment({
        CLAUDE_PROJECT_DIR: root,
      });

      const entries = yield* sessionState.list(call, 'debug').pipe(environment);
      const folder = yield* sessionState.folder(call).pipe(environment);

      assert.strictEqual(run.exitCode, 2);
      assert.notInclude(run.stderr, 'policy_decided');
      assert.strictEqual(folder, path.join(root, '.git', 'harness-kit', 'session-1'));
      assert.include(String(entries), 'message=policy_decided');
      assert.include(String(entries), 'policy=no-push');
    });
  });
});
