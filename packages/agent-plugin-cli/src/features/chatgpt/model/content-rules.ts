import { Array, Function, Option, pipe, Result, type Schema, String } from 'effect';

import type { PluginManifest } from '#src/features/chatgpt/model/plugin-manifest.ts';
import { entryAt, hasEntry, type PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure, warning } from '#src/shared/model/diagnostic.ts';
import { resolvePath } from '#src/shared/model/package-path.ts';
import { fieldOf, requireString } from '#src/shared/model/text-field.ts';

/**
 * A manifest field that points at one of the plugin's content files or folders, and the codes its problems carry.
 */
interface ContentPath {
  readonly code: string;
  readonly field: string;
  readonly kind: 'directory' | 'file';
  readonly missing: string;
  readonly notKind: string;
  readonly target: string;
}

/**
 * Where the plugin's content is, as far as it is declared and present, and the problems found on the way.
 */
export interface PluginContent {
  readonly appsFile: Option.Option<string>;
  readonly diagnostics: readonly Diagnostic[];
  readonly mcpFile: Option.Option<string>;
  readonly skillsFolder: Option.Option<string>;
}

/**
 * A content path as read: where it leads, when it leads somewhere valid, and its problems.
 */
interface PathReading {
  readonly diagnostics: readonly Diagnostic[];
  readonly path: Option.Option<string>;
}

/**
 * The skills folder.
 */
export const SKILLS_FOLDER = 'skills';

/**
 * The file that binds registered MCP servers.
 */
export const APPS_FILE = '.app.json';

/**
 * The MCP manifest of the codex layout.
 */
export const CODEX_MCP_FILE = '.mcp.json';

/**
 * The MCP manifest of the portable layout.
 */
export const PORTABLE_MCP_FILE = 'mcp.json';

/**
 * The `skills` field.
 */
const SKILLS: ContentPath = {
  code: 'plugin_skills_path',
  field: 'skills',
  kind: 'directory',
  missing: 'plugin_skills_directory_missing',
  notKind: 'plugin_skills_path_not_directory',
  target: SKILLS_FOLDER,
};

/**
 * The `apps` field.
 */
const APPS: ContentPath = {
  code: 'plugin_apps_path',
  field: 'apps',
  kind: 'file',
  missing: 'plugin_apps_file_missing',
  notKind: 'plugin_apps_path_not_file',
  target: APPS_FILE,
};

/**
 * The `mcpServers` field.
 */
const MCP_SERVERS: ContentPath = {
  code: 'plugin_mcp_path',
  field: 'mcpServers',
  kind: 'file',
  missing: 'plugin_mcp_file_missing',
  notKind: 'plugin_mcp_path_not_file',
  target: CODEX_MCP_FILE,
};

/**
 * A root file the plugin may hold without declaring it, and the warning ChatGPT's import gives when it does.
 */
interface IgnoredFile {
  readonly code: string;
  readonly file: string;
  readonly message: string;
}

/**
 * A reading that leads nowhere and found nothing wrong.
 */
const NO_PATH: PathReading = {
  diagnostics: [],
  path: Option.none(),
};

/**
 * Requires a declared content path to name its one supported target.
 */
const requireTarget = (file: string, spec: ContentPath, value: Schema.Json): Result.Result<string, Diagnostic> => {
  return pipe(
    requireString(value, failure(`${spec.code}_wrong_type`, file, `${spec.field} must be a path string`)),
    Result.flatMap((text) => {
      if (String.isEmpty(String.trim(text))) {
        return Result.fail(failure(`${spec.code}_empty`, file, `${spec.field} must not be empty; set it to ./${spec.target} or remove it`));
      }

      if (!Option.contains(resolvePath('', text), spec.target)) {
        return Result.fail(failure(`${spec.code}_unsupported`, file, `${spec.field} must be ./${spec.target}, not ${text}`));
      }

      return Result.succeed(spec.target);
    }),
  );
};

/**
 * Requires a declared target to exist as the right kind of entry.
 */
const requireEntry = (snapshot: PluginSnapshot, spec: ContentPath): Result.Result<string, Diagnostic> => {
  const entry = entryAt(snapshot, spec.target);

  if (Option.isNone(entry)) {
    return Result.fail(failure(spec.missing, spec.target, `${spec.field} declares ./${spec.target}, which does not exist`));
  }

  if (entry.value.type !== spec.kind) {
    return Result.fail(failure(spec.notKind, spec.target, `./${spec.target} must be a ${spec.kind}, not a ${entry.value.type}`));
  }

  return Result.succeed(spec.target);
};

/**
 * Reads the content path a manifest object declares in one field; an absent field declares none.
 */
const declaredPath = (snapshot: PluginSnapshot, manifest: PluginManifest, spec: ContentPath): PathReading => {
  return pipe(
    fieldOf(manifest.openai, spec.field),
    Option.match({
      onNone: Function.constant(NO_PATH),
      onSome: (value) => {
        const path = Result.flatMap(requireTarget(manifest.file, spec, value), () => {
          return requireEntry(snapshot, spec);
        });

        return {
          diagnostics: pipe(path, Result.getFailure, Option.toArray),
          path: Result.getSuccess(path),
        };
      },
    }),
  );
};

/**
 * Reads a content entry that the layout imports by its place alone, without a manifest field.
 */
const placedPath = (snapshot: PluginSnapshot, spec: ContentPath): PathReading => {
  if (!hasEntry(snapshot, spec.target)) {
    return NO_PATH;
  }

  const path = requireEntry(snapshot, spec);

  return {
    diagnostics: pipe(path, Result.getFailure, Option.toArray),
    path: Result.getSuccess(path),
  };
};

/**
 * Warns about a root file the plugin holds but does not declare, which ChatGPT ignores.
 */
const ignoredFile = (snapshot: PluginSnapshot, declared: PathReading, ignored: IgnoredFile): readonly Diagnostic[] => {
  if (!hasEntry(snapshot, ignored.file) || Option.isSome(declared.path) || Array.isReadonlyArrayNonEmpty(declared.diagnostics)) {
    return [];
  }

  return [warning(ignored.code, ignored.file, ignored.message)];
};

/**
 * The skills folder: the one the codex manifest declares, or the root `skills/` folder when it declares none.
 */
const skillsPath = (snapshot: PluginSnapshot, manifest: PluginManifest): PathReading => {
  if (manifest.layout === 'codex' && Option.isSome(fieldOf(manifest.openai, SKILLS.field))) {
    return declaredPath(snapshot, manifest, SKILLS);
  }

  return placedPath(snapshot, SKILLS);
};

/**
 * The MCP manifest: `.mcp.json` as the codex manifest declares it, or the portable layout's `mcp.json`.
 */
const mcpPath = (snapshot: PluginSnapshot, manifest: PluginManifest): PathReading => {
  if (manifest.layout !== 'codex') {
    return placedPath(snapshot, {
      ...MCP_SERVERS,
      target: PORTABLE_MCP_FILE,
    });
  }

  return declaredPath(snapshot, manifest, MCP_SERVERS);
};

/**
 * How `.mcp.json` was declared: by the codex manifest's field, and never by the portable layout, which reads
 * `mcp.json`.
 */
const codexMcpPath = (manifest: PluginManifest, mcp: PathReading): PathReading => {
  if (manifest.layout !== 'codex') {
    return NO_PATH;
  }

  return mcp;
};

/**
 * Reads where the plugin's skills, MCP servers and app bindings are, and warns about the root files ChatGPT would
 * ignore.
 */
export const readContent = (snapshot: PluginSnapshot, manifest: PluginManifest): PluginContent => {
  const skills = skillsPath(snapshot, manifest);
  const apps = declaredPath(snapshot, manifest, APPS);
  const mcp = mcpPath(snapshot, manifest);

  return {
    appsFile: apps.path,
    diagnostics: [
      ...skills.diagnostics,
      ...apps.diagnostics,
      ...mcp.diagnostics,
      ...ignoredFile(snapshot, apps, {
        code: 'undeclared_app_manifest_ignored',
        file: APPS_FILE,
        message: `./${APPS_FILE} is imported only when the manifest's apps field is ./${APPS_FILE}`,
      }),
      ...ignoredFile(snapshot, codexMcpPath(manifest, mcp), {
        code: 'undeclared_mcp_manifest_ignored',
        file: CODEX_MCP_FILE,
        message: `./${CODEX_MCP_FILE} is imported only when the codex manifest's mcpServers field is ./${CODEX_MCP_FILE}`,
      }),
    ],
    mcpFile: mcp.path,
    skillsFolder: skills.path,
  };
};
