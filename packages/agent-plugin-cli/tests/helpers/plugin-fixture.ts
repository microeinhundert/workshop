import { Effect, FileSystem, Path, Predicate, Record, Schema, Struct } from 'effect';

/**
 * What a ChatGPT listing shows of the example plugin.
 */
const INTERFACE = {
  capabilities: [],
  category: 'Productivity',
  defaultPrompt: ['Save my work'],
  developerName: 'Example',
  displayName: 'Example',
  longDescription: 'Example keeps the work of a conversation so that it can be picked up later.',
  shortDescription: 'Keep your work',
};

/**
 * The manifest fields every example manifest shares.
 */
const IDENTITY = {
  author: {
    name: 'Example',
  },
  description: 'Keeps the work of a conversation.',
  name: 'example',
  version: '1.0.0',
};

/**
 * The smallest bound plugin with a skill linking to one guide.
 */
export const PLUGIN_FILES = {
  '.app.json': {
    apps: {
      example: {
        id: 'asdk_app_example',
      },
    },
  },
  '.codex-plugin/plugin.json': {
    ...IDENTITY,
    apps: './.app.json',
    interface: INTERFACE,
    skills: './skills',
  },
  'plugin.json': {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
    ...IDENTITY,
    extensions: {
      'com.openai': {
        apps: './.app.json',
        interface: INTERFACE,
      },
    },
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
export const MCP_PLUGIN_FILES = {
  'mcp.json': {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: {
      images: {
        extensions: {
          'com.openai': {
            auth: {
              type: 'none',
            },
          },
        },
        type: 'streamable-http',
        url: 'https://mcp.example.com',
      },
    },
  },
  'plugin.json': {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
    ...IDENTITY,
    extensions: {
      'com.openai': {
        interface: INTERFACE,
      },
    },
  },
  'skills/example/references/work.md': PLUGIN_FILES['skills/example/references/work.md'],
  'skills/example/SKILL.md': PLUGIN_FILES['skills/example/SKILL.md'],
} as const satisfies {
  readonly [key: string]: Schema.Json;
};

/**
 * The smallest Claude Code plugin with a skill, a command and an MCP server, each in the folder or file Claude Code
 * reads it from by default.
 */
export const CLAUDE_PLUGIN_FILES = {
  '.claude-plugin/plugin.json': {
    ...IDENTITY,
  },
  '.mcp.json': {
    mcpServers: {
      images: {
        command: 'node',
      },
    },
  },
  'commands/hello.md': '---\ndescription: Say hello\n---\nSay hello to the user.',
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

/**
 * Creates a valid Claude Code plugin, replacing or adding only the files a scenario changes.
 */
export const claudePluginFixture = (
  overrides: {
    readonly [key: string]: Schema.Json;
  } = {},
) => {
  return filesFixture(Struct.assign(CLAUDE_PLUGIN_FILES, overrides));
};
