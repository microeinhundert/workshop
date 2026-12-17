import { Array, Effect, Order, pipe, Predicate, Record, Schema, String, Struct } from 'effect';

import type { PackageEntry, PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { CLAUDE_PLUGIN_FILES, MCP_PLUGIN_FILES, PLUGIN_FILES } from '#tests/helpers/plugin-fixture.ts';

/**
 * The content of one file of an in-memory plugin: text verbatim, bytes as given, any other JSON encoded.
 */
export type SnapshotContent = Schema.Json | Uint8Array;

/**
 * Encodes fixture manifests as compact JSON, for the in-memory snapshots of the model tests. A fixture folder holds the
 * same manifests as test-kit writes them (indented by two spaces, ended by a line break), so a snapshot is not
 * byte-equal to the folder `readPlugin` reads.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The bytes of one file of an in-memory plugin.
 */
const bytesOf = Effect.fnUntraced(function* (content: SnapshotContent) {
  if (Predicate.isUint8Array(content)) {
    return content;
  }

  const text = yield* Predicate.isString(content) ? Effect.succeed(content) : encodeJson(content);

  return new TextEncoder().encode(text);
});

/**
 * The folders a file path lies in, outermost first: `a/b/c.md` lies in `a` and `a/b`.
 */
const foldersOf = (path: string): readonly string[] => {
  const folders = pipe(path, String.split('/'), Array.dropRight(1));

  // `Array.range(1, 0)` is `[1]`, so the take keeps a top-level file from naming itself as a folder.
  const counts = Array.take(Array.range(1, folders.length), folders.length);

  return Array.map(counts, (count) => {
    return Array.join(Array.take(folders, count), '/');
  });
};

/**
 * Orders entries as the reader returns them: by path segment, so a folder's files come right after it (`a`, `a/b`,
 * `a-c`), where plain string order would put `a-c` before `a/b`.
 */
const byPath = Order.mapInput(Array.makeOrder(Order.String), (entry: PackageEntry) => {
  return String.split(entry.path, '/');
});

/**
 * A snapshot of the given files, with an entry for every folder they lie in, in path order, as `readPlugin` would read
 * them from disk.
 */
export const snapshotOf = Effect.fnUntraced(function* (files: { readonly [path: string]: SnapshotContent }, extra: readonly PackageEntry[] = []) {
  const fileEntries = yield* Effect.forEach(
    Record.toEntries(files),
    ([path, content]) => {
      return Effect.map(bytesOf(content), (bytes): PackageEntry => {
        return {
          bytes,
          path,
          type: 'file',
        };
      });
    },
    {
      concurrency: 1,
    },
  );

  const folders = pipe(Record.keys(files), Array.flatMap(foldersOf), Array.dedupe);

  const folderEntries = Array.map(folders, (path): PackageEntry => {
    return {
      path,
      type: 'directory',
    };
  });

  const snapshot: PluginSnapshot = {
    entries: Array.sort([...fileEntries, ...folderEntries, ...extra], byPath),
  };

  return snapshot;
});

/**
 * A snapshot of the valid bound plugin (two manifests, an app and a skill), with only the files a scenario changes
 * replaced or added.
 */
export const pluginSnapshot = (
  overrides: {
    readonly [path: string]: SnapshotContent;
  } = {},
) => {
  return snapshotOf(Struct.assign(PLUGIN_FILES, overrides));
};

/**
 * A snapshot of the valid portable plugin (one manifest, an MCP server and a skill), with only the files a scenario
 * changes replaced or added.
 */
export const mcpPluginSnapshot = (
  overrides: {
    readonly [path: string]: SnapshotContent;
  } = {},
) => {
  return snapshotOf(Struct.assign(MCP_PLUGIN_FILES, overrides));
};

/**
 * A snapshot without one file of the valid plugin it starts from.
 */
export const withoutFile = (snapshot: PluginSnapshot, path: string): PluginSnapshot => {
  return {
    entries: Array.filter(snapshot.entries, (entry) => {
      return entry.path !== path;
    }),
  };
};

/**
 * A snapshot of the valid Claude Code plugin (a skill, a command and an MCP server), with only the files a scenario
 * changes replaced or added.
 */
export const claudePluginSnapshot = (
  overrides: {
    readonly [path: string]: SnapshotContent;
  } = {},
) => {
  return snapshotOf(Struct.assign(CLAUDE_PLUGIN_FILES, overrides));
};
