import { Array, ByteSize, Function, Match, Option } from 'effect';

import { type AppCheck, checkApps } from '#src/features/chatgpt/model/app-rules.ts';
import { readContent } from '#src/features/chatgpt/model/content-rules.ts';
import { checkInterface } from '#src/features/chatgpt/model/interface-rules.ts';
import { checkMcpServers, type McpCheck } from '#src/features/chatgpt/model/mcp-rules.ts';
import { checkManifest, CODEX_MANIFEST, type PluginManifest, PORTABLE_MANIFEST } from '#src/features/chatgpt/model/plugin-manifest.ts';
import { AGENT_FILE, agentDiagnostics } from '#src/features/chatgpt/model/skill-agent.ts';
import type { CheckOptions } from '#src/features/plugin/model/check-options.ts';
import type { Platform, PlatformCheck } from '#src/features/plugin/model/platform.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import type { SkillDialect } from '#src/features/skill/model/skill-dialect.ts';
import { checkSkills, type SkillsCheck } from '#src/features/skill/model/skill-rules.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';

/**
 * The top-level entries of a plugin folder that ChatGPT packages: the manifests, the MCP and app files, `skills/` and
 * `assets/`. Anything else in the folder (a README, tests, a `package.json`) stays behind.
 */
const PACKAGE_ROOTS: readonly string[] = ['.app.json', '.codex-plugin', '.mcp.json', 'assets', 'mcp.json', 'plugin.json', 'skills'];

/**
 * How ChatGPT reads skills: it refuses one that breaks the conventions, limits a `plugin:skill` identity to 64
 * characters and reads a skill's `agents/openai.yaml`.
 */
export const CHATGPT_SKILLS: SkillDialect = {
  conventions: 'enforced',
  folderDiagnostics: (scope) => {
    return agentDiagnostics({
      file: `${scope.folder}/${AGENT_FILE}`,
      folder: scope.folder,
      snapshot: scope.snapshot,
    });
  },
  maxIdentity: Option.some(64),
};

/**
 * The parts of a plugin its manifest points at, each checked.
 */
interface ContentChecks {
  readonly apps: AppCheck;
  readonly diagnostics: readonly Diagnostic[];
  readonly mcp: McpCheck;
  readonly skills: SkillsCheck;
}

/**
 * A check of apps the manifest does not declare.
 */
const NO_APPS: AppCheck = {
  apps: [],
  diagnostics: [],
};

/**
 * A check of MCP servers the manifest does not declare.
 */
const NO_MCP: McpCheck = {
  diagnostics: [],
  remote: false,
  servers: [],
};

/**
 * A check of skills the manifest does not declare.
 */
const NO_SKILLS: SkillsCheck = {
  diagnostics: [],
  skills: [],
};

/**
 * Checks the skills folder, MCP manifest and app binding a manifest points at.
 */
const checkContent = (snapshot: PluginSnapshot, manifest: PluginManifest, options: CheckOptions): ContentChecks => {
  const content = readContent(snapshot, manifest);

  return {
    apps: Option.match(content.appsFile, {
      onNone: Function.constant(NO_APPS),
      onSome: (file) => {
        return checkApps(snapshot, file, options.target);
      },
    }),
    diagnostics: content.diagnostics,
    mcp: Option.match(content.mcpFile, {
      onNone: Function.constant(NO_MCP),
      onSome: (file) => {
        return checkMcpServers(snapshot, file, options.target);
      },
    }),
    skills: Option.match(content.skillsFolder, {
      onNone: Function.constant(NO_SKILLS),
      onSome: (folder) => {
        return checkSkills({
          catalog: options.catalog,
          dialect: CHATGPT_SKILLS,
          folder,
          pluginName: manifest.name,
          snapshot,
        });
      },
    }),
  };
};

/**
 * Whether a package gives ChatGPT an MCP server or an app to run.
 */
const hasServerOrApp = (content: ContentChecks): boolean => {
  return Array.isReadonlyArrayNonEmpty(content.mcp.servers) || Array.isReadonlyArrayNonEmpty(content.apps.apps);
};

/**
 * The error of a package without a valid skill that gives ChatGPT no MCP server or app either.
 */
const packageSurfaceDiagnostics = (manifest: PluginManifest, content: ContentChecks): readonly Diagnostic[] => {
  if (hasServerOrApp(content)) {
    return [];
  }

  return [failure('plugin_runtime_surface_missing', manifest.file, 'the plugin must hold at least one valid skill, MCP server or app')];
};

/**
 * The error of a plugin that gives ChatGPT nothing to run: a submission needs a valid skill, a package a valid skill,
 * MCP server or app.
 */
const surfaceDiagnostics = (manifest: PluginManifest, content: ContentChecks, options: CheckOptions): readonly Diagnostic[] => {
  if (Array.isReadonlyArrayNonEmpty(content.skills.skills)) {
    return [];
  }

  return Match.value(options.target).pipe(
    Match.when('package', () => {
      return packageSurfaceDiagnostics(manifest, content);
    }),
    Match.when('submission', () => {
      return [failure('plugin_runtime_surface_missing', manifest.file, 'a submission must hold at least one valid skill')];
    }),
    Match.exhaustive,
  );
};

/**
 * The check of a plugin whose manifest could be read: its content, interface and runtime surface.
 */
const manifestCheck = (snapshot: PluginSnapshot, manifest: PluginManifest, options: CheckOptions): PlatformCheck => {
  const content = checkContent(snapshot, manifest, options);

  const interfaceDiagnostics = checkInterface({
    manifest,
    remoteServer: content.mcp.remote,
    snapshot,
    target: options.target,
  });

  return {
    components: [
      {
        kind: 'skills',
        names: content.skills.skills,
      },
      {
        kind: 'mcpServers',
        names: content.mcp.servers,
      },
      {
        kind: 'apps',
        names: content.apps.apps,
      },
    ],
    diagnostics: [...content.diagnostics, ...interfaceDiagnostics, ...content.skills.diagnostics, ...content.mcp.diagnostics, ...content.apps.diagnostics, ...surfaceDiagnostics(manifest, content, options)],
    name: manifest.name,
    version: manifest.version,
  };
};

/**
 * Checks a ChatGPT plugin: its manifest and interface, the skills, MCP servers and app binding it declares.
 */
const checkChatGptPlugin = (snapshot: PluginSnapshot, options: CheckOptions): PlatformCheck => {
  const manifest = checkManifest(snapshot);

  return Option.match(manifest.manifest, {
    onNone: () => {
      return {
        components: [],
        diagnostics: manifest.diagnostics,
        name: Option.none(),
        version: Option.none(),
      };
    },
    onSome: (value) => {
      const check = manifestCheck(snapshot, value, options);

      return {
        ...check,
        diagnostics: [...manifest.diagnostics, ...check.diagnostics],
      };
    },
  });
};

/**
 * ChatGPT (and Codex): a plugin is marked by `plugin.json` or `.codex-plugin/plugin.json`, uploaded as an archive
 * within ChatGPT's limits, without symbolic links.
 */
export const chatgptPlatform: Platform = {
  archive: Option.some({
    maxEntries: 5000,
    maxMemberSize: ByteSize.mebibytes(100),
    maxSegments: 20,
    maxTotalSize: ByteSize.mebibytes(512),
  }),
  check: checkChatGptPlugin,
  id: 'chatgpt',
  isPackaged: (name) => {
    return Array.contains(PACKAGE_ROOTS, name);
  },
  label: 'ChatGPT',
  markers: [PORTABLE_MANIFEST, CODEX_MANIFEST],
  symlinks: 'refused',
};
