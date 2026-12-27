import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { checkHooks } from '#src/features/claude/model/hook-rules.ts';
import { messagesOf } from '#tests/helpers/check-snapshot.ts';
import { check, HOOKS_FILE, hooksFile } from '#tests/helpers/claude-hooks.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

describe('Hook rules (matchers and handlers)', () => {
  describe('matchers', () => {
    it.effect('warns of a matcher that is no object and of one without a hooks array', () => {
      return Effect.gen(function* () {
        const notObject = yield* check(hooksFile('Stop', 'x'));

        const noHooks = yield* check(
          hooksFile('Stop', {
            hooks: 'x',
          }),
        );

        const absent = yield* check(hooksFile('Stop', {}));

        assert.deepStrictEqual(notObject.brief, [`warning hook_matcher_wrong_type ${HOOKS_FILE}`]);
        assert.deepStrictEqual(noHooks.brief, [`warning hook_matcher_hooks_missing ${HOOKS_FILE}`]);
        assert.deepStrictEqual(absent.brief, [`warning hook_matcher_hooks_missing ${HOOKS_FILE}`]);
        assert.deepStrictEqual(notObject.events, []);
      });
    });

    it.effect('refuses a matcher that is no string, which keeps the event from loading', () => {
      return Effect.gen(function* () {
        const result = yield* check(
          hooksFile('Stop', {
            hooks: [{ command: 'x', type: 'command' }],
            matcher: 1,
          }),
        );

        assert.deepStrictEqual(result, {
          brief: [`error hook_matcher_not_string ${HOOKS_FILE}`],
          events: [],
          remote: false,
        });
      });
    });
  });

  describe('handlers', () => {
    it.effect('warns of a handler that is no object, of a missing or unknown type and of a missing field', () => {
      return Effect.gen(function* () {
        const result = yield* check(
          hooksFile('Stop', {
            hooks: ['x', {}, { type: 'bogus' }, { type: 'command' }, { server: 's', type: 'mcp_tool' }, { command: 1, type: 'command' }],
          }),
        );

        assert.deepStrictEqual(result.brief, [
          `warning hook_handler_wrong_type ${HOOKS_FILE}`,
          `warning hook_type_unknown ${HOOKS_FILE}`,
          `warning hook_type_unknown ${HOOKS_FILE}`,
          `warning hook_handler_field_missing ${HOOKS_FILE}`,
          `warning hook_handler_field_missing ${HOOKS_FILE}`,
          `warning hook_handler_field_missing ${HOOKS_FILE}`,
        ]);
        assert.deepStrictEqual(result.events, []);
      });
    });

    it.effect('names the problem and its place in the message', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf(
          hooksFile('Stop', {
            hooks: [{}, { type: 'bogus' }, { type: 'mcp_tool' }],
          }),
        );

        const messages = messagesOf(checkHooks(snapshot, {}).diagnostics);

        assert.deepStrictEqual(messages, [
          'hooks.Stop.0.hooks.0: unknown hook type missing; entry ignored at runtime',
          'hooks.Stop.0.hooks.1: unknown hook type bogus; entry ignored at runtime',
          'hooks.Stop.0.hooks.2: a mcp_tool hook needs a string server; entry ignored at runtime',
          'hooks.Stop.0.hooks.2: a mcp_tool hook needs a string tool; entry ignored at runtime',
        ]);
      });
    });

    it.effect('keeps the event when one handler runs beside one that is skipped', () => {
      return Effect.gen(function* () {
        const result = yield* check(
          hooksFile('Stop', {
            hooks: [{ command: 'x', type: 'command' }, { type: 'bogus' }],
          }),
        );

        assert.deepStrictEqual(result, {
          brief: [`warning hook_type_unknown ${HOOKS_FILE}`],
          events: ['Stop'],
          remote: false,
        });
      });
    });
  });
});
