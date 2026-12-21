import { DatabaseSync } from 'node:sqlite';

import { Effect, Schema } from 'effect';

import migration from '#drizzle/0000_profiles.sql?raw';
import worker from '#src/app/site.ts';
import type { Database } from '#src/features/profiles/api/database.ts';

/**
 * D1 returns a promise even though the fixture uses synchronous SQLite.
 */
const asPromise = <Value>(read: () => Value) => {
  return Effect.runPromise(Effect.sync(read));
};

/**
 * Execute bound operations against one prepared statement.
 */
const bindStatement = (sqlite: DatabaseSync, query: string, values: readonly string[]) => {
  const statement = sqlite.prepare(query);

  return {
    all: () => {
      return asPromise(() => {
        return {
          results: statement.all(...values),
        };
      });
    },
    first: () => {
      return asPromise(() => {
        return statement.get(...values) ?? null;
      });
    },
    run: () => {
      return asPromise(() => {
        return {
          meta: statement.run(...values),
        };
      });
    },
  };
};

/**
 * Bind each D1 operation to a real SQLite statement.
 */
const databaseFor = (sqlite: DatabaseSync): Database => {
  return {
    prepare: (query) => {
      return {
        bind: (...values) => {
          return bindStatement(sqlite, query, values);
        },
      };
    },
  };
};

/**
 * The transport sends actual JSON and exercises the exported Worker.
 */
const encode = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * Issue a request with the same identity header Sites injects.
 */
const transport = (database: Database) => {
  return Effect.fnUntraced(function* (path: string, init: RequestInit) {
    return yield* Effect.promise(() => {
      return worker.fetch(new Request(`https://example.org${path}`, init), {
        DB: database,
      });
    });
  });
};

/**
 * Return response text to check protocol details as well as payloads.
 */
const rpc = (fetch: (path: string, init: RequestInit) => Effect.Effect<Response>) => {
  return Effect.fnUntraced(function* (method: string, params: Schema.Json = {}, owner: string = 'alice') {
    const body = yield* encode({
      id: 42,
      jsonrpc: '2.0',
      method,
      params,
    });

    const response = yield* fetch('/mcp', {
      body,
      headers: {
        'oai-authenticated-user-id': owner,
      },
      method: 'POST',
    });

    return yield* Effect.promise(() => {
      return response.text();
    });
  });
};

/**
 * Release the in-memory database when the test scope closes.
 */
const openDatabase = Effect.acquireRelease(
  Effect.sync(() => {
    return new DatabaseSync(':memory:');
  }),
  (connection) => {
    return Effect.sync(() => {
      connection.close();
    });
  },
);

/**
 * A fresh migration and connection per test.
 */
export const client = Effect.gen(function* () {
  const sqlite = yield* openDatabase;

  sqlite.exec(migration);

  const fetch = transport(databaseFor(sqlite));
  const call = rpc(fetch);

  /**
   * Invoke an operation with an explicit caller for isolation checks.
   */
  const tool = Effect.fnUntraced(function* (name: string, input: Schema.Json = {}, owner: string = 'alice') {
    return yield* call(
      'tools/call',
      {
        arguments: input,
        name,
      },
      owner,
    );
  });

  return {
    bindings: {
      DB: databaseFor(sqlite),
    },
    call,
    fetch,
    sqlite,
    tool,
  };
});
