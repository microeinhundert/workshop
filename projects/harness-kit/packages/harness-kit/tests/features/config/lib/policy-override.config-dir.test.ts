import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, Path } from 'effect';

import { answer, environment, refusing } from '#tests/helpers/overridden-policies.ts';

layer(NodeServices.layer)('Policy overrides in the Claude Code configuration folder', (it) => {
  it.effect('an allow file in $CLAUDE_CONFIG_DIR is read from the variable’s folder, else from ~/.claude', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const home = yield* temporaryDirectory({
        '.claude/allow': 'guard\n',
      });

      const configured = yield* temporaryDirectory({
        allow: 'guard\n',
      });

      const policies = [
        refusing('guard', {
          allowFile: '$CLAUDE_CONFIG_DIR/allow',
        }),
      ];

      const fromVariable = yield* answer(
        policies,
        'rm -rf build',
        environment(home, {
          CLAUDE_CONFIG_DIR: configured,
        }),
      );

      const fromHome = yield* answer(policies, 'rm -rf build', environment(home));

      assert.strictEqual(fromVariable, `Override: the allow file ${path.join(configured, 'allow')} lets through what Policy guard refuses (guard refuses it.).`);
      assert.strictEqual(fromHome, `Override: the allow file ${path.join(home, '.claude/allow')} lets through what Policy guard refuses (guard refuses it.).`);
    });
  });

  it.effect('an allow file in $CLAUDE_CONFIG_DIR that lies inside the project is never read', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        '.claude/allow': 'guard\n',
      });

      const path = yield* Path.Path;

      const text = yield* answer(
        [
          refusing('guard', {
            allowFile: '$CLAUDE_CONFIG_DIR/allow',
          }),
        ],
        'rm -rf build',
        ConfigProvider.fromUnknown({
          CLAUDE_CONFIG_DIR: path.join(project, '.claude'),
          CLAUDE_PROJECT_DIR: project,
          HOME: project,
        }),
      );

      assert.strictEqual(text, 'guard refuses it.\nFix: Do something else.');
    });
  });
});
