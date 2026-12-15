import { Array, Function, Match, Option } from 'effect';

import { type AppCheck, checkApps } from '#src/features/plugin/model/app-rules.ts';
import { archiveDiagnostics } from '#src/features/plugin/model/archive-rules.ts';
import type { CheckOptions } from '#src/features/plugin/model/check-options.ts';
import { readContent } from '#src/features/plugin/model/content-rules.ts';
import { checkInterface } from '#src/features/plugin/model/interface-rules.ts';
import { checkMcpServers, type McpCheck } from '#src/features/plugin/model/mcp-rules.ts';
import { checkManifest, type PluginManifest } from '#src/features/plugin/model/plugin-manifest.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { checkSkills, type SkillsCheck } from '#src/features/skill/model/skill-rules.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';

/**
 * What checking one plugin gives: its identity where the manifest declares it, the skills, MCP servers and apps that
 * passed, and every problem found.
 */
export interface PluginReport {
  readonly apps: readonly string[];
  readonly diagnostics: readonly Diagnostic[];
  readonly mcpServers: readonly string[];
  readonly name: Option.Option<string>;
  readonly skills: readonly string[];
  readonly version: Option.Option<string>;
}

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
 * A check of a part the manifest does not declare.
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
 * The report of a plugin whose manifest could be read.
 */
const manifestReport = (snapshot: PluginSnapshot, manifest: PluginManifest, options: CheckOptions) => {
  const content = checkContent(snapshot, manifest, options);

  const interfaceDiagnostics = checkInterface({
    manifest,
    remoteServer: content.mcp.remote,
    snapshot,
    target: options.target,
  });

  return {
    apps: content.apps.apps,
    diagnostics: [...content.diagnostics, ...interfaceDiagnostics, ...content.skills.diagnostics, ...content.mcp.diagnostics, ...content.apps.diagnostics, ...surfaceDiagnostics(manifest, content, options)],
    mcpServers: content.mcp.servers,
    name: manifest.name,
    skills: content.skills.skills,
    version: manifest.version,
  };
};

/**
 * Checks a plugin package against the host's rules for the given target: its manifest and interface, the skills, MCP
 * servers and app binding it declares, and the limits of the archive it would be uploaded as.
 */
export const checkPlugin = (snapshot: PluginSnapshot, options: CheckOptions): PluginReport => {
  const manifest = checkManifest(snapshot);

  const archive = archiveDiagnostics(snapshot);

  return Option.match(manifest.manifest, {
    onNone: () => {
      return {
        apps: [],
        diagnostics: [...manifest.diagnostics, ...archive],
        mcpServers: [],
        name: Option.none(),
        skills: [],
        version: Option.none(),
      };
    },
    onSome: (value) => {
      const report = manifestReport(snapshot, value, options);

      return {
        ...report,
        diagnostics: [...manifest.diagnostics, ...report.diagnostics, ...archive],
      };
    },
  });
};
