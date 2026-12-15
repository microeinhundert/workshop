import { Effect, FileSystem, Path, Predicate, Record, Schema, Struct } from 'effect';

/**
 * The smallest bound plugin with a skill linking to one guide.
 */
const PLUGIN_FILES = {
  '.app.json': {
    apps: {
      example: {
        id: 'app_example',
      },
    },
  },
  '.codex-plugin/plugin.json': {
    name: 'example',
    version: '1.0.0',
  },
  'plugin.json': {
    name: 'example',
    version: '1.0.0',
  },
  'skills/example/references/work.md': '# Saved work\n[Back](../SKILL.md#router)',
  'skills/example/SKILL.md': '---\nname: example\ndescription: An example skill\n---\n# Router\n[Work](references/work.md#saved-work)',
} as const satisfies {
  readonly [key: string]: Schema.Json;
};

/**
 * The smallest portable plugin: one manifest, one MCP server and the same skill, with no compatibility manifest and no
 * App binding.
 */
const MCP_PLUGIN_FILES = {
  'mcp.json': {
    mcpServers: {
      images: {
        type: 'streamable-http',
        url: 'https://mcp.example.com',
      },
    },
  },
  'plugin.json': PLUGIN_FILES['plugin.json'],
  'skills/example/references/work.md': PLUGIN_FILES['skills/example/references/work.md'],
  'skills/example/SKILL.md': PLUGIN_FILES['skills/example/SKILL.md'],
} as const satisfies {
  readonly [key: string]: Schema.Json;
};

/**
 * Encodes fixture manifests through the same JSON boundary used by Node tooling.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Writes text verbatim or encodes a fixture manifest before writing it.
 */
const writeFile = Effect.fnUntraced(function* (root: string, file: string, content: Schema.Json) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* Predicate.isString(content) ? Effect.succeed(content) : encodeJson(content);
  yield* fileSystem.makeDirectory(path.dirname(path.join(root, file)), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(root, file), text);
});

/**
 * Creates a scoped temporary directory; every file is removed when the test scope closes.
 */
export const filesFixture = Effect.fnUntraced(function* (files: { readonly [key: string]: Schema.Json }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const root = yield* fileSystem.makeTempDirectoryScoped();
  yield* Effect.forEach(
    Record.toEntries(files),
    ([file, content]) => {
      return writeFile(root, file, content);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return root;
});

/**
 * Creates a valid plugin, replacing or adding only the files a scenario changes.
 */
export const pluginFixture = (
  overrides: {
    readonly [key: string]: Schema.Json;
  } = {},
) => {
  return filesFixture(Struct.assign(PLUGIN_FILES, overrides));
};

/**
 * Creates a valid portable plugin that connects an MCP server, replacing or adding only the files a scenario changes.
 */
export const mcpPluginFixture = (
  overrides: {
    readonly [key: string]: Schema.Json;
  } = {},
) => {
  return filesFixture(Struct.assign(MCP_PLUGIN_FILES, overrides));
};
