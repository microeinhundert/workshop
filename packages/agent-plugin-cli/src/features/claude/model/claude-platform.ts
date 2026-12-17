import { Array, Function, Option, pipe, Result } from 'effect';

import { checkClaudeManifest, type ClaudeManifest, MANIFEST_FILE } from '#src/features/claude/model/claude-manifest.ts';
import { type DeclaredPaths, declaredPaths } from '#src/features/claude/model/component-paths.ts';
import { checkHooks, type HooksCheck } from '#src/features/claude/model/hook-rules.ts';
import { checkLspServers, type LspServersCheck } from '#src/features/claude/model/lsp-rules.ts';
import { AGENTS, checkMarkdownComponents, COMMANDS, type MarkdownCheck, OUTPUT_STYLES } from '#src/features/claude/model/markdown-components.ts';
import { checkMcpServers, type McpServersCheck } from '#src/features/claude/model/mcp-rules.ts';
import { submissionDiagnostics, type SubmissionScope } from '#src/features/claude/model/submission-rules.ts';
import type { CheckOptions } from '#src/features/plugin/model/check-options.ts';
import type { ComponentGroup, ComponentKind, Platform, PlatformCheck } from '#src/features/plugin/model/platform.ts';
import { entryAt, type PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import type { SkillDialect } from '#src/features/skill/model/skill-dialect.ts';
import { checkSkills, type SkillsCheck } from '#src/features/skill/model/skill-rules.ts';
import { type Diagnostic, warning } from '#src/shared/model/diagnostic.ts';

/**
 * The folder Claude Code reads skills from when the manifest declares none beside it.
 */
const SKILLS_FOLDER = 'skills';

/**
 * How Claude Code reads skills: it loads one that breaks the conventions, naming it after its folder, sets no limit on
 * a `plugin:skill` identity and reads nothing beside `SKILL.md` that a skill does not link.
 */
const CLAUDE_SKILLS: SkillDialect = {
  conventions: 'advised',
  folderDiagnostics: Function.constant([]),
  maxIdentity: Option.none(),
};

/**
 * Whether the package holds a folder at a path.
 */
const isFolder = (snapshot: PluginSnapshot, path: string) => {
  return pipe(
    entryAt(snapshot, path),
    Option.exists((entry) => {
      return entry.type === 'directory';
    }),
  );
};

/**
 * The folders of skills Claude Code reads: `skills/` and each folder the manifest's `skills` declares.
 */
const skillFolders = (snapshot: PluginSnapshot, declared: DeclaredPaths): readonly string[] => {
  return pipe(
    declared.paths,
    Array.filterMap((path) => {
      if (path.entry.type !== 'directory') {
        return Result.failVoid;
      }

      return Result.succeed(path.entry.path);
    }),
    Array.prepend(SKILLS_FOLDER),
    Array.dedupe,
    Array.filter((folder) => {
      return isFolder(snapshot, folder);
    }),
  );
};

/**
 * The skills of every folder Claude Code reads them from: `skills/` and each folder the manifest's `skills` declares.
 */
const checkAllSkills = (snapshot: PluginSnapshot, manifest: ClaudeManifest, options: CheckOptions): SkillsCheck => {
  const declared = declaredPaths(snapshot, manifest.json, 'skills');

  const checks = Array.map(skillFolders(snapshot, declared), (folder) => {
    return checkSkills({
      catalog: options.catalog,
      dialect: CLAUDE_SKILLS,
      folder,
      pluginName: manifest.name,
      snapshot,
    });
  });

  return {
    diagnostics: [
      ...declared.diagnostics,
      ...Array.flatMap(checks, (check) => {
        return check.diagnostics;
      }),
    ],
    skills: Array.flatMap(checks, (check) => {
      return check.skills;
    }),
  };
};

/**
 * The warning of a `CLAUDE.md` at the plugin root, which Claude Code never reads from a plugin.
 */
const memoryDiagnostics = (snapshot: PluginSnapshot): readonly Diagnostic[] => {
  if (Option.isNone(entryAt(snapshot, 'CLAUDE.md'))) {
    return [];
  }

  return [warning('claude_md_ignored', 'CLAUDE.md', "Claude Code does not load a plugin's CLAUDE.md; move its guidance into a skill, command or agent")];
};

/**
 * The submission rules, for a plugin checked for the directory.
 */
const targetDiagnostics = (scope: SubmissionScope, options: CheckOptions): readonly Diagnostic[] => {
  if (options.target !== 'submission') {
    return [];
  }

  return submissionDiagnostics(scope);
};

/**
 * The checks of every kind of component a Claude Code plugin gives.
 */
interface ComponentChecks {
  readonly agents: MarkdownCheck;
  readonly commands: MarkdownCheck;
  readonly hooks: HooksCheck;
  readonly lsp: LspServersCheck;
  readonly mcp: McpServersCheck;
  readonly outputStyles: MarkdownCheck;
  readonly skills: SkillsCheck;
}

/**
 * Checks every component of a plugin whose manifest could be read, or that has none.
 */
const checkComponents = (snapshot: PluginSnapshot, manifest: ClaudeManifest, options: CheckOptions): ComponentChecks => {
  return {
    agents: checkMarkdownComponents(snapshot, manifest.json, AGENTS),
    commands: checkMarkdownComponents(snapshot, manifest.json, COMMANDS),
    hooks: checkHooks(snapshot, manifest.json),
    lsp: checkLspServers(snapshot, manifest.json),
    mcp: checkMcpServers(snapshot, manifest.json),
    outputStyles: checkMarkdownComponents(snapshot, manifest.json, OUTPUT_STYLES),
    skills: checkAllSkills(snapshot, manifest, options),
  };
};

/**
 * One kind of component with the names that passed.
 */
const groupOf = (kind: ComponentKind, names: readonly string[]): ComponentGroup => {
  return {
    kind,
    names,
  };
};

/**
 * The problems every component check found.
 */
const componentDiagnostics = (checked: ComponentChecks): readonly Diagnostic[] => {
  return [...checked.skills.diagnostics, ...checked.commands.diagnostics, ...checked.agents.diagnostics, ...checked.outputStyles.diagnostics, ...checked.hooks.diagnostics, ...checked.mcp.diagnostics, ...checked.lsp.diagnostics];
};

/**
 * The check of a plugin whose manifest could be read, or that has none: every component it gives Claude Code.
 */
const manifestCheck = (snapshot: PluginSnapshot, manifest: ClaudeManifest, options: CheckOptions): PlatformCheck => {
  const checked = checkComponents(snapshot, manifest, options);
  const { agents, commands, hooks, lsp, mcp, outputStyles, skills } = checked;

  const scope = {
    json: manifest.json,
    remote: mcp.remote || hooks.remote,
    snapshot,
  };

  return {
    components: [
      groupOf('skills', skills.skills),
      groupOf('commands', commands.names),
      groupOf('agents', agents.names),
      groupOf('hooks', hooks.events),
      groupOf('mcpServers', mcp.servers),
      groupOf('lspServers', lsp.servers),
      groupOf('outputStyles', outputStyles.names),
    ],
    diagnostics: [...memoryDiagnostics(snapshot), ...componentDiagnostics(checked), ...targetDiagnostics(scope, options)],
    name: manifest.name,
    version: manifest.version,
  };
};

/**
 * Checks a Claude Code plugin: its manifest and every component it declares or keeps in the default folders.
 */
const checkClaudePlugin = (snapshot: PluginSnapshot, options: CheckOptions): PlatformCheck => {
  const manifest = checkClaudeManifest(snapshot, options.target);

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
 * Claude Code: a plugin is marked by `.claude-plugin/plugin.json` and installed as its whole folder, symbolic links
 * followed.
 */
export const claudePlatform: Platform = {
  archive: Option.none(),
  check: checkClaudePlugin,
  id: 'claude',
  isPackaged: Function.constTrue,
  label: 'Claude Code',
  markers: [MANIFEST_FILE],
  symlinks: 'followed',
};
