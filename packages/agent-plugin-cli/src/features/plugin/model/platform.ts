import { type ByteSize, Option, type Predicate, Schema } from 'effect';

import type { CheckOptions } from '#src/features/plugin/model/check-options.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import type { Diagnostic } from '#src/shared/model/diagnostic.ts';

/**
 * The platforms a plugin is built for: ChatGPT (and Codex), or Claude Code.
 */
export const PlatformIdSchema = Schema.Literals(['chatgpt', 'claude']);

/**
 * A platform a plugin is built for.
 */
export type PlatformId = typeof PlatformIdSchema.Type;

/**
 * The kinds of part a plugin gives its host, each named in the plural as the report lists them.
 */
export const ComponentKindSchema = Schema.Literals(['agents', 'apps', 'commands', 'hooks', 'lspServers', 'mcpServers', 'outputStyles', 'skills']);

/**
 * A kind of part a plugin gives its host.
 */
export type ComponentKind = typeof ComponentKindSchema.Type;

/**
 * The parts of one kind that passed their rules, by name.
 */
export const ComponentGroupSchema = Schema.Struct({
  kind: ComponentKindSchema,
  names: Schema.Array(Schema.String),
});

/**
 * The parts of one kind that passed their rules, by name.
 */
export type ComponentGroup = typeof ComponentGroupSchema.Type;

/**
 * What a platform's rules give for one plugin: its identity where the manifest declares it, the parts that passed and
 * every problem found.
 */
export interface PlatformCheck {
  readonly components: readonly ComponentGroup[];
  readonly diagnostics: readonly Diagnostic[];
  readonly name: Option.Option<string>;
  readonly version: Option.Option<string>;
}

/**
 * What reading a platform's manifest found: its problems and the manifest the plugin is read from, when one could be
 * read.
 */
export interface ManifestCheck<Manifest> {
  readonly diagnostics: readonly Diagnostic[];
  readonly manifest: Option.Option<Manifest>;
}

/**
 * A plugin's check from its manifest's: only the manifest's problems where no manifest could be read, else the check
 * of the manifest read, after them.
 */
export const checkFromManifest = <Manifest>({ diagnostics, manifest }: ManifestCheck<Manifest>, checkRead: (manifest: Manifest) => PlatformCheck): PlatformCheck => {
  return Option.match(manifest, {
    onNone: () => {
      return {
        components: [],
        diagnostics,
        name: Option.none(),
        version: Option.none(),
      };
    },
    onSome: (value) => {
      const check = checkRead(value);

      return {
        ...check,
        diagnostics: [...diagnostics, ...check.diagnostics],
      };
    },
  });
};

/**
 * The limits of the archive a platform uploads a plugin as.
 */
export interface ArchiveLimits {
  readonly maxEntries: number;
  readonly maxMemberSize: ByteSize.ByteSize;
  readonly maxSegments: number;
  readonly maxTotalSize: ByteSize.ByteSize;
}

/**
 * What a platform does with a symbolic link in a plugin: follows it when it installs the plugin, or refuses the
 * plugin.
 */
export type SymlinkPolicy = 'followed' | 'refused';

/**
 * One platform a plugin can be built for: how its plugins are recognised, which of a folder's entries it packages, the
 * archive limits it holds them to and the rules it checks them by. The core reads, reports and stages every platform's
 * plugins the same way and knows nothing else about them.
 */
export interface Platform {
  /**
   * The limits of the archive the platform uploads, none for a platform that installs plugins as folders.
   */
  readonly archive: Option.Option<ArchiveLimits>;
  /**
   * Checks the packaged entries of a plugin against the platform's rules.
   */
  readonly check: (snapshot: PluginSnapshot, options: CheckOptions) => PlatformCheck;
  readonly id: PlatformId;
  /**
   * Whether the platform packages a top-level entry of the plugin folder, by its name.
   */
  readonly isPackaged: Predicate.Predicate<string>;
  /**
   * The platform's name for people, as in "Claude Code".
   */
  readonly label: string;
  /**
   * The files whose presence marks a folder as a plugin for the platform; the first is the one to create.
   */
  readonly markers: readonly [string, ...string[]];
  /**
   * What the platform does with a symbolic link in the plugin.
   */
  readonly symlinks: SymlinkPolicy;
}
