import type { WireArguments } from '@studio/test-kit/shared/lib/wire.ts';
import { Deferred, Effect, Fiber } from 'effect';

import { memoryDatabase, migratedDatabase, openingDatabase } from '#tests/helpers/memory-database.ts';
import { stallingWrites, type WriteStall } from '#tests/helpers/stalled-writes.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * A client that can drop its request: the signal the request carries and the disconnect.
 */
export interface ClientConnection {
  readonly disconnect: () => void;
  readonly signal: AbortSignal;
}

/**
 * A client connection the test can drop.
 */
export const clientConnection = (): ClientConnection => {
  const controller = new AbortController();

  return {
    disconnect: () => {
      controller.abort();
    },
    signal: controller.signal,
  };
};

/**
 * Answers a call as the given operation does, but only once the test releases it; the test learns when the call arrived.
 */
export const stalled = <Call extends readonly unknown[], Answer>(stall: WriteStall, answer: (...call: Call) => Promise<Answer>) => {
  return (...call: Call) => {
    Deferred.doneUnsafe(stall.entered, Effect.void);

    return stall.release.pipe(Deferred.await, Effect.runPromise).then(() => {
      return answer(...call);
    });
  };
};

/**
 * A call a test holds back.
 */
export const newStall = (): WriteStall => {
  return {
    entered: Deferred.makeUnsafe<void>(),
    release: Deferred.makeUnsafe<void>(),
  };
};

/**
 * A fresh in-memory database, migrated or not.
 */
const databaseOf = (isMigrated: boolean) => {
  if (isMigrated) {
    return migratedDatabase;
  }

  return memoryDatabase;
};

/**
 * A Studio fixture whose database holds back the writes a test arms with `writes.stall`; an unmigrated one when asked.
 */
export const studioWithStallableWrites = Effect.fnUntraced(function* (isMigrated: boolean) {
  const database = yield* databaseOf(isMigrated);
  const writes = stallingWrites(database);

  const fixture = yield* studio({
    isMigrated,
    replacements: openingDatabase(writes.database),
  });

  return {
    database,
    fixture,
    writes,
  };
});

/**
 * Sends a request, drops the client once the held-back write is about to run, then lets the write go on and waits for
 * the request to end.
 */
export const droppedDuringWrite = Effect.fnUntraced(function* <Success, Failure>(request: Effect.Effect<Success, Failure>, stall: WriteStall, client: ClientConnection) {
  const pending = yield* request.pipe(Effect.exit, Effect.forkChild);
  yield* Deferred.await(stall.entered);
  client.disconnect();
  yield* Deferred.succeed(stall.release, undefined);

  return yield* Fiber.join(pending);
});

/**
 * Whether the signed-in user's BFL key is saved.
 */
export const isConnected = Effect.fnUntraced(function* (fixture: Studio) {
  const client = yield* fixture.rpc();
  const status = yield* client.ConnectionStatus();

  return status.connected;
});

/**
 * A tool call through MCP that the client can abort.
 */
interface AbortableToolCall {
  readonly args: WireArguments;
  readonly name: string;
  readonly signal: AbortSignal;
}

/**
 * Calls a tool through MCP with a signal the test can abort, answering the raw response.
 */
export const abortableToolCall = (fixture: Studio, { args, name, signal }: AbortableToolCall) => {
  return fixture.request('/mcp', {
    body: {
      id: 1,
      jsonrpc: '2.0',
      method: 'tools/call',
      params: {
        _meta: {
          'io.modelcontextprotocol/clientCapabilities': {},
          'io.modelcontextprotocol/protocolVersion': '2026-07-28',
        },
        arguments: args,
        name,
      },
    },
    headers: {
      accept: 'application/json, text/event-stream',
      'mcp-method': 'tools/call',
      'mcp-name': name,
      'mcp-protocol-version': '2026-07-28',
    },
    requestOrigin: null,
    signal,
  });
};
