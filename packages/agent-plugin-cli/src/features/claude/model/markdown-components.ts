import { Array, Function, Option, pipe, Predicate, Result, type Schema, String } from 'effect';

import { MANIFEST_FILE } from '#src/features/claude/model/claude-manifest.ts';
import { type DeclaredPath, declaredPaths } from '#src/features/claude/model/component-paths.ts';
import { isStringOrStrings } from '#src/features/claude/model/string-or-strings.ts';
import { entriesBelow, entryAt, type PluginSnapshot, textAt } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure, isFailure, warning } from '#src/shared/model/diagnostic.ts';
import { type FrontMatter, requireOptionalFrontMatter } from '#src/shared/model/front-matter.ts';
import { stringOf } from '#src/shared/model/json-value.ts';
import { folderOf } from '#src/shared/model/package-path.ts';
import { fieldOf } from '#src/shared/model/text-field.ts';

/**
 * A Markdown file of a component kind and the folder its name is read below.
 */
interface MarkdownFile {
  readonly path: string;
  readonly root: string;
}

/**
 * How Claude Code reads one kind of Markdown component: the manifest field and default folder it is found in, the
 * prefix of its codes, whether a declared path may name a folder, whether a file without front matter is reported, and
 * the kind's own rules for its front matter and name.
 */
export interface MarkdownKind {
  readonly code: string;
  readonly field: string;
  /**
   * The kind's own problems with a file's front matter fields.
   */
  readonly fieldDiagnostics: (file: string, fields: Schema.JsonObject) => readonly Diagnostic[];
  readonly folder: string;
  readonly folders: 'allowed' | 'refused';
  readonly frontMatter: 'expected' | 'optional';
  /**
   * The name Claude Code gives a component, from its file and front matter.
   */
  readonly nameOf: (file: MarkdownFile, fields: Schema.JsonObject) => string;
}

/**
 * What the rules of one Markdown kind give: the problems found and the names of the components without errors.
 */
export interface MarkdownCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly names: readonly string[];
}

/**
 * One component's problems and its name.
 */
interface ComponentCheck {
  readonly diagnostics: readonly Diagnostic[];
  readonly name: Option.Option<string>;
}

/**
 * Whether a path names a Markdown file.
 */
const isMarkdown = (path: string) => {
  return pipe(path, String.endsWith('.md'));
};

/**
 * The path of a file below its root folder, without the `.md` extension.
 */
const stemBelow = (file: MarkdownFile) => {
  if (String.isEmpty(file.root)) {
    return pipe(file.path, String.slice(0, -'.md'.length));
  }

  return pipe(file.path, String.slice(file.root.length + 1), String.slice(0, -'.md'.length));
};

/**
 * The last segment of a file's stem: `review` for `agents/team/review.md`.
 */
const baseStem = (file: MarkdownFile) => {
  return pipe(stemBelow(file), String.split('/'), Array.lastNonEmpty);
};

/**
 * The name a front matter field declares, else the file's base stem.
 */
const declaredName = (file: MarkdownFile, fields: Schema.JsonObject) => {
  return pipe(
    fieldOf(fields, 'name'),
    Option.flatMap(stringOf),
    Option.filter(String.isNonEmpty),
    Option.getOrElse(() => {
      return baseStem(file);
    }),
  );
};

/**
 * The Markdown files at any depth below a folder, named below it.
 */
const filesBelow = (snapshot: PluginSnapshot, folder: string): readonly MarkdownFile[] => {
  return pipe(
    entriesBelow(snapshot, folder),
    Array.filterMap((entry) => {
      if (entry.type !== 'file' || !isMarkdown(entry.path)) {
        return Result.failVoid;
      }

      return Result.succeed({
        path: entry.path,
        root: folder,
      });
    }),
  );
};

/**
 * The Markdown files of the kind's default folder, none when the plugin has no such folder.
 */
const defaultFiles = (snapshot: PluginSnapshot, kind: MarkdownKind): readonly MarkdownFile[] => {
  return pipe(
    entryAt(snapshot, kind.folder),
    Option.filter((entry) => {
      return entry.type === 'directory';
    }),
    Option.match({
      onNone: Array.empty<MarkdownFile>,
      onSome: () => {
        return filesBelow(snapshot, kind.folder);
      },
    }),
  );
};

/**
 * The Markdown files a declared path names, or the problem: a file must be Markdown, and a folder is taken only where
 * the kind allows one.
 */
const requireDeclaredFiles = (snapshot: PluginSnapshot, kind: MarkdownKind, declared: DeclaredPath): Result.Result<readonly MarkdownFile[], Diagnostic> => {
  if (declared.entry.type !== 'directory') {
    if (!isMarkdown(declared.entry.path)) {
      return Result.fail(failure(`${kind.code}_path_not_markdown`, MANIFEST_FILE, `${declared.label} must name a .md file: ${declared.entry.path}`));
    }

    return Result.succeed([
      {
        path: declared.entry.path,
        root: folderOf(declared.entry.path),
      },
    ]);
  }

  if (kind.folders !== 'refused') {
    return Result.succeed(filesBelow(snapshot, declared.entry.path));
  }

  return Result.fail(failure(`${kind.code}_path_not_file`, MANIFEST_FILE, `${declared.label} must name .md files, not a folder: ${declared.entry.path}`));
};

/**
 * Turns a problem the host only warns about into a warning.
 */
const asWarning = (diagnostic: Diagnostic): Diagnostic => {
  return warning(diagnostic.code, diagnostic.file, diagnostic.message);
};

/**
 * What a file with front matter it cannot read gives: its whole text as the body, and the problem as a warning.
 */
const unreadFrontMatter = (diagnostic: Diagnostic, text: string) => {
  return {
    diagnostics: [asWarning(diagnostic)],
    frontMatter: {
      body: text,
      fields: {},
    },
  };
};

/**
 * Reads a file's front matter the way Claude Code does: a file without it, or with front matter it cannot read, still
 * loads, without metadata, so either is at most a warning.
 */
const readFrontMatter = (
  kind: MarkdownKind,
  file: string,
  text: string,
): {
  readonly diagnostics: readonly Diagnostic[];
  readonly frontMatter: FrontMatter;
} => {
  const site = {
    code: kind.code,
    file,
  };

  return Result.match(requireOptionalFrontMatter(site, text), {
    onFailure: (diagnostic) => {
      return unreadFrontMatter(diagnostic, text);
    },
    onSuccess: (read) => {
      if (kind.frontMatter !== 'expected') {
        return {
          diagnostics: [],
          frontMatter: read.frontMatter,
        };
      }

      return read;
    },
  });
};

/**
 * Checks one Markdown component: its text, front matter and the kind's own rules.
 */
const checkFile = (snapshot: PluginSnapshot, kind: MarkdownKind, file: MarkdownFile): ComponentCheck => {
  const text = textAt(snapshot, file.path);

  if (Option.isNone(text)) {
    return {
      diagnostics: [failure(`${kind.code}_invalid_utf8`, file.path, 'must be valid UTF-8')],
      name: Option.none(),
    };
  }

  const read = readFrontMatter(kind, file.path, text.value);

  return {
    diagnostics: [...read.diagnostics, ...kind.fieldDiagnostics(file.path, read.frontMatter.fields)],
    name: Option.some(kind.nameOf(file, read.frontMatter.fields)),
  };
};

/**
 * The files of a kind with each path once, in the order found.
 */
const distinctFiles = (files: readonly MarkdownFile[]) => {
  return Array.dedupeWith(files, (left, right) => {
    return left.path === right.path;
  });
};

/**
 * The name of a component without errors, as a list of one, or an empty list.
 */
const validName = (check: ComponentCheck): readonly string[] => {
  if (Array.some(check.diagnostics, isFailure)) {
    return [];
  }

  return Option.toArray(check.name);
};

/**
 * Checks every component of a Markdown kind: those of its default folder and those the manifest's field declares,
 * which Claude Code loads beside them.
 */
export const checkMarkdownComponents = (snapshot: PluginSnapshot, json: Schema.JsonObject, kind: MarkdownKind): MarkdownCheck => {
  const declared = declaredPaths(snapshot, json, kind.field);

  const found = Array.map(declared.paths, (path) => {
    return requireDeclaredFiles(snapshot, kind, path);
  });

  const files = distinctFiles([...defaultFiles(snapshot, kind), ...Array.flatten(Array.getSuccesses(found))]);

  const checks = Array.map(files, (file) => {
    return checkFile(snapshot, kind, file);
  });

  return {
    diagnostics: [
      ...declared.diagnostics,
      ...Array.getFailures(found),
      ...Array.flatMap(checks, (check) => {
        return check.diagnostics;
      }),
    ],
    names: Array.flatMap(checks, validName),
  };
};

/**
 * Commands: Markdown prompts in `commands/`, a folder or file the manifest declares, named by their path below it with
 * `:` between folders. `allowed-tools` lists tools by name.
 */
export const COMMANDS: MarkdownKind = {
  code: 'command',
  field: 'commands',
  fieldDiagnostics: (file, fields) => {
    return pipe(
      fieldOf(fields, 'allowed-tools'),
      Option.filter(Predicate.not(isStringOrStrings)),
      Option.map(() => {
        return failure('command_allowed_tools_wrong_type', file, 'allowed-tools must be a string or a list of strings');
      }),
      Option.toArray,
    );
  },
  folder: 'commands',
  folders: 'allowed',
  frontMatter: 'expected',
  nameOf: (file) => {
    return pipe(stemBelow(file), String.replaceAll('/', ':'));
  },
};

/**
 * Agents: Markdown subagent definitions in `agents/` or files the manifest declares one by one, named by their front
 * matter or their file. Claude Code picks an agent by its description.
 */
export const AGENTS: MarkdownKind = {
  code: 'agent',
  field: 'agents',
  fieldDiagnostics: (file, fields) => {
    return pipe(
      fieldOf(fields, 'description'),
      Option.flatMap(stringOf),
      Option.filter(String.isNonEmpty),
      Option.match({
        onNone: () => {
          return [warning('agent_description_missing', file, 'has no description, so Claude Code has nothing to choose the agent by')];
        },
        onSome: Array.empty<Diagnostic>,
      }),
    );
  },
  folder: 'agents',
  folders: 'refused',
  frontMatter: 'expected',
  nameOf: declaredName,
};

/**
 * Output styles: Markdown system prompts in `output-styles/` or a folder or file the manifest declares, named by their
 * front matter or their file. Front matter is optional.
 */
export const OUTPUT_STYLES: MarkdownKind = {
  code: 'output_style',
  field: 'outputStyles',
  fieldDiagnostics: Function.constant([]),
  folder: 'output-styles',
  folders: 'allowed',
  frontMatter: 'optional',
  nameOf: declaredName,
};
