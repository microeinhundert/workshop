// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/features/views/lib/component-views.ts';
import { Console, Effect, MutableRef, Stream } from 'effect';
import { TestConsole } from 'effect/testing';

import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { hostedWindow } from '#tests/helpers/hosted-window.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';

describe('MCP Apps window bridge warnings', () => {
  it.live('warns once of a tool result or ui/initialize answer it cannot read, and of nothing else', () => {
    return Effect.gen(function* () {
      const host = yield* hostedWindow;
      const posted = yield* postedMethods;

      yield* Stream.runDrain(windowBridge(host.viewWindow).toolResults).pipe(Effect.forkScoped);
      yield* settled('the bridge posted ui/initialize', () => {
        return MutableRef.get(posted).includes('ui/initialize');
      });

      yield* host.sendFromHost({
        jsonrpc: '2.0',
        method: 'ui/notifications/tool-input',
        params: 'not read',
      });
      yield* host.sendFromHost({
        id: 1,
        jsonrpc: '2.0',
      });
      yield* host.sendFromHost({
        jsonrpc: '2.0',
        method: 'ui/notifications/tool-result',
        params: 'no result',
      });

      const warned = yield* TestConsole.warnLines;

      assert.deepStrictEqual(warned, [
        'The Studio widget could not read a message of the host:',
        'the answer to ui/initialize: Missing key\n  at ["result"]',
        'The Studio widget could not read a message of the host:',
        'ui/notifications/tool-result: Expected object\n  at ["params"]',
      ]);
    }).pipe(Effect.provideServiceEffect(Console.Console, TestConsole.make));
  });
});
