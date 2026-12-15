import { Array, Function, Option, pipe, Predicate, Schema, String } from 'effect';

import type { Target } from '#src/features/plugin/model/check-options.ts';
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
 * The names of one kind of runtime surface, as the confirmation lists them, or nothing when there are none.
 */
const surfaceOf = (noun: string, names: readonly string[]): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(names)) {
    return [];
  }

  const label = Predicate.isTupleOf(names, 1) ? noun : `${noun}s`;

  return [`${label} ${Array.join(names, ', ')}`];
};

/**
 * What a plugin gives ChatGPT, as the confirmation names it: its skills, apps and MCP servers.
 */
const surfacesOf = (report: PluginReport) => {
  return Array.join([...surfaceOf('skill', report.skills), ...surfaceOf('app', report.apps), ...surfaceOf('MCP server', report.mcpServers)], '; ');
};

/**
 * How the summary names a plugin: its name and version where the manifest declares them, otherwise its folder.
 */
const identityOf = (plugin: CheckedPlugin) => {
  const name = Option.getOrElse(plugin.report.name, () => {
    return plugin.folder;
  });

  return Option.match(plugin.report.version, {
    onNone: Function.constant(name),
    onSome: (version) => {
      return `${name} ${version}`;
    },
  });
};

/**
 * The line that sums one plugin up: what it gives ChatGPT when it passes, how many problems it has otherwise.
 */
export const summaryLine = (plugin: CheckedPlugin, strict: boolean) => {
  const errors = diagnosticsOf(plugin.report.diagnostics, 'error').length;
  const warnings = diagnosticsOf(plugin.report.diagnostics, 'warning').length;
  const problems = `${counted(errors, 'error')}, ${counted(warnings, 'warning')}`;

  if (!isValid(plugin.report, strict)) {
    return `plugin ${identityOf(plugin)} is invalid (${problems})`;
  }

  if (warnings > 0) {
    return `plugin ${identityOf(plugin)} is valid with ${counted(warnings, 'warning')} (${surfacesOf(plugin.report)})`;
  }

  return `plugin ${identityOf(plugin)} is valid (${surfacesOf(plugin.report)})`;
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
  apps: Schema.Array(Schema.String),
  diagnostics: Schema.Array(DiagnosticSchema),
  folder: Schema.String,
  mcpServers: Schema.Array(Schema.String),
  name: Schema.OptionFromNullOr(Schema.String),
  skills: Schema.Array(Schema.String),
  valid: Schema.Boolean,
  version: Schema.OptionFromNullOr(Schema.String),
});

/**
 * The JSON output of the command: how the plugins were judged, whether all passed, and each plugin's report.
 */
export const JsonOutputSchema = Schema.Struct({
  plugins: Schema.Array(JsonPluginSchema),
  strict: Schema.Boolean,
  target: Schema.Literals(['package', 'submission']),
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
