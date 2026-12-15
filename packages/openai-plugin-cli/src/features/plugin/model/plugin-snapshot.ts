import { Array, Option, pipe, String } from 'effect';

import { utf8Text } from '#src/shared/model/encoded-text.ts';

/**
 * A regular file of the package and its bytes.
 */
export interface FileEntry {
  readonly bytes: Uint8Array;
  readonly path: string;
  readonly type: 'file';
}

/**
 * An entry of the package that holds no bytes of its own: a folder, a symbolic link (never followed) or a special
 * file.
 */
export interface OtherEntry {
  readonly path: string;
  readonly type: 'directory' | 'other' | 'symlink';
}

/**
 * One entry of the package, at its plugin-relative path with forward slashes.
 */
export type PackageEntry = FileEntry | OtherEntry;

/**
 * What a plugin packages, as read once from disk: every entry the host receives, sorted by path.
 */
export interface PluginSnapshot {
  readonly entries: readonly PackageEntry[];
}

/**
 * The paths the host reads from a plugin's root: the manifests and the folders of skills and assets. Workspace files
 * beside them (a package manifest, a README, build output) are not packaged.
 */
export const PACKAGE_ROOTS: readonly string[] = ['.app.json', '.codex-plugin', '.mcp.json', 'assets', 'mcp.json', 'plugin.json', 'skills'];

/**
 * The names a package never carries, at any depth: macOS AppleDouble files (`._*`, which hold extended attributes),
 * Finder's `.DS_Store`, the `__MACOSX` folder that zip archives of macOS add, and installed dependencies.
 */
const UNPACKAGED_NAMES: readonly string[] = ['.DS_Store', '__MACOSX', 'node_modules'];

/**
 * Whether an entry name is file metadata or workspace tooling that no package carries.
 */
export const isUnpackagedName = (name: string) => {
  return pipe(name, String.startsWith('._')) || Array.contains(UNPACKAGED_NAMES, name);
};

/**
 * The entry at a package path.
 */
export const entryAt = (snapshot: PluginSnapshot, path: string) => {
  return Array.findFirst(snapshot.entries, (entry) => {
    return entry.path === path;
  });
};

/**
 * The regular file at a package path.
 */
export const fileAt = (snapshot: PluginSnapshot, path: string): Option.Option<FileEntry> => {
  return pipe(
    entryAt(snapshot, path),
    Option.filter((entry): entry is FileEntry => {
      return entry.type === 'file';
    }),
  );
};

/**
 * Whether the package holds an entry at a path.
 */
export const hasEntry = (snapshot: PluginSnapshot, path: string) => {
  return Option.isSome(entryAt(snapshot, path));
};

/**
 * The UTF-8 text of the regular file at a package path, or none when the file is absent or no valid UTF-8.
 */
export const textAt = (snapshot: PluginSnapshot, path: string) => {
  return pipe(
    fileAt(snapshot, path),
    Option.flatMap((file) => {
      return utf8Text(file.bytes);
    }),
  );
};

/**
 * The entries below a package folder, at any depth.
 */
export const entriesBelow = (snapshot: PluginSnapshot, folder: string) => {
  return Array.filter(snapshot.entries, (entry) => {
    return pipe(entry.path, String.startsWith(`${folder}/`));
  });
};
