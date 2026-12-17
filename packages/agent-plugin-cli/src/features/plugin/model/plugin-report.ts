import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, Predicate, Schema, String } from 'effect';

import { type Target, TargetSchema } from '#src/features/plugin/model/check-options.ts';
import { type ComponentGroup, ComponentGroupSchema, type ComponentKind, PlatformIdSchema } from '#src/features/plugin/model/platform.ts';
import type { PluginReport } from '#src/features/plugin/model/plugin-check.ts';
import { type Diagnostic, DiagnosticSchema, diagnosticsOf, isFailure } from '#src/shared/model/diagnostic.ts';

/**
 * One checked plugin: the folder it was read from, as the command was given it, and its report.
 */
export interface CheckedPlugin {
  readonly folder: string;
  readonly report: PluginReport;
}

/**
 * How the checked plugins are judged: for the target they were checked for, and with warnings failing the plugin under
 * `--strict`.
 */
export interface Verdict {
  readonly strict: boolean;
  readonly target: Target;
}

/**
 * What the command prints: a line per plugin on standard output and a line per diagnostic on standard error.
 */
export interface TextOutput {
  readonly stderr: readonly string[];
  readonly stdout: readonly string[];
}

/**
 * Whether a report passes: it holds no error, and under `--strict` no warning either.
 */
export const isValid = (report: PluginReport, strict: boolean) => {
  if (strict) {
    return Array.isReadonlyArrayEmpty(report.diagnostics);
  }

  return !Array.some(report.diagnostics, isFailure);
};

/**
 * Whether every checked plugin passes.
 */
export const allValid = (plugins: readonly CheckedPlugin[], strict: boolean) => {
  return Array.every(plugins, (plugin) => {
    return isValid(plugin.report, strict);
  });
};

/**
 * A count with its noun, the noun in the plural unless the count is one.
 */
const counted = (count: number, noun: string) => {
  if (count === 1) {
    return `1 ${noun}`;
  }

  return `${count} ${noun}s`;
};

/**
 * The path a person finds a diagnostic's file at: the plugin folder joined to the plugin-relative file, or the folder
 * itself for a diagnostic about the whole package.
 */
const locationOf = (folder: string, file: string) => {
  const base = pipe(folder, String.replace(/\/+$/u, ''));

  if (file !== '.') {
    return `${base}/${file}`;
  }

  return base;
};

/**
 * One diagnostic as a line: its severity, where it is, what is wrong and its code.
 */
export const diagnosticLine = (folder: string, diagnostic: Diagnostic) => {
  return `${diagnostic.severity} ${locationOf(folder, diagnostic.file)}: ${diagnostic.message} [${diagnostic.code}]`;
};

/**
 * The noun the confirmation names one part of each kind with.
 */
const NOUNS = LookupTable.make<ComponentKind, string>({
  agents: 'agent',
  apps: 'app',
  commands: 'command',
  hooks: 'hook',
  lspServers: 'LSP server',
  mcpServers: 'MCP server',
  outputStyles: 'output style',
  skills: 'skill',
});

/**
 * The names of one kind of part, as the confirmation lists them, or nothing when there are none.
 */
const componentOf = (group: ComponentGroup): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(group.names)) {
    return [];
  }

  const noun = NOUNS.get(group.kind);
  const label = Predicate.isTupleOf(group.names, 1) ? noun : `${noun}s`;

  return [`${label} ${Array.join(group.names, ', ')}`];
};

/**
 * What a plugin gives its host, as the confirmation names it: its parts of every kind, or that it gives none.
 */
const componentsOf = (report: PluginReport) => {
  const parts = Array.flatMap(report.components, componentOf);

  if (Array.isReadonlyArrayEmpty(parts)) {
    return 'no components';
  }

  return Array.join(parts, '; ');
};

/**
 * How the summary names a plugin: its platform where it was recognised, and its name and version where the manifest
 * declares them, otherwise its folder.
 */
const identityOf = (plugin: CheckedPlugin) => {
  const name = Option.getOrElse(plugin.report.name, () => {
    return plugin.folder;
  });

  const versioned = Option.match(plugin.report.version, {
    onNone: Function.constant(name),
    onSome: (version) => {
      return `${name} ${version}`;
    },
  });

  return Option.match(plugin.report.platform, {
    onNone: () => {
      return `plugin ${versioned}`;
    },
    onSome: (platform) => {
      return `${platform} plugin ${versioned}`;
    },
  });
};

/**
 * The line that sums one plugin up: what it gives its host when it passes, how many problems it has otherwise.
 */
export const summaryLine = (plugin: CheckedPlugin, strict: boolean) => {
  const errors = diagnosticsOf(plugin.report.diagnostics, 'error').length;
  const warnings = diagnosticsOf(plugin.report.diagnostics, 'warning').length;
  const problems = `${counted(errors, 'error')}, ${counted(warnings, 'warning')}`;

  if (!isValid(plugin.report, strict)) {
    return `${identityOf(plugin)} is invalid (${problems})`;
  }

  if (warnings > 0) {
    return `${identityOf(plugin)} is valid with ${counted(warnings, 'warning')} (${componentsOf(plugin.report)})`;
  }

  return `${identityOf(plugin)} is valid (${componentsOf(plugin.report)})`;
};

/**
 * The text the command prints for the checked plugins.
 */
export const textOutput = (plugins: readonly CheckedPlugin[], strict: boolean): TextOutput => {
  return {
    stderr: Array.flatMap(plugins, (plugin) => {
      return Array.map(plugin.report.diagnostics, (diagnostic) => {
        return diagnosticLine(plugin.folder, diagnostic);
      });
    }),
    stdout: Array.map(plugins, (plugin) => {
      return summaryLine(plugin, strict);
    }),
  };
};

/**
 * One plugin in the JSON output.
 */
const JsonPluginSchema = Schema.Struct({
  components: Schema.Array(ComponentGroupSchema),
  diagnostics: Schema.Array(DiagnosticSchema),
  folder: Schema.String,
  name: Schema.OptionFromNullOr(Schema.String),
  platform: Schema.OptionFromNullOr(PlatformIdSchema),
  valid: Schema.Boolean,
  version: Schema.OptionFromNullOr(Schema.String),
});

/**
 * The JSON output of the command: how the plugins were judged, whether all passed, and each plugin's report.
 */
export const JsonOutputSchema = Schema.Struct({
  plugins: Schema.Array(JsonPluginSchema),
  strict: Schema.Boolean,
  target: TargetSchema,
  valid: Schema.Boolean,
});

/**
 * The JSON output of the command.
 */
export type JsonOutput = typeof JsonOutputSchema.Type;

/**
 * The JSON output of the checked plugins.
 */
export const jsonOutput = (plugins: readonly CheckedPlugin[], verdict: Verdict): JsonOutput => {
  return {
    plugins: Array.map(plugins, (plugin) => {
      return {
        ...plugin.report,
        folder: plugin.folder,
        valid: isValid(plugin.report, verdict.strict),
      };
    }),
    strict: verdict.strict,
    target: verdict.target,
    valid: allValid(plugins, verdict.strict),
  };
};

/**
 * Why the run fails when a plugin does not pass: how many of the checked plugins are invalid.
 */
export const invalidMessage = (plugins: readonly CheckedPlugin[], strict: boolean) => {
  const invalid = Array.filter(plugins, (plugin) => {
    return !isValid(plugin.report, strict);
  }).length;

  return `${invalid} of ${counted(plugins.length, 'plugin')} invalid`;
};
