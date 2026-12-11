import { Array, Match, Option, pipe, Schema } from 'effect';

import { nameSegments, PathSegment, patternSegments, segmentsMeet } from '#src/shared/model/glob-match.ts';

/**
 * What self-protection guards, each of which a configuration may switch off:
 *
 * - `config`: the harness configuration's files, every one of its `extend` chain, and the allow files its overrides
 *   name.
 * - `settings`: Claude Code's settings (`.claude/settings.json` and `.claude/settings.local.json`), which register the
 *   hooks.
 * - `pluginHooks`: a plugin's `hooks/hooks.json`, which registers a plugin's hooks.
 * - `state`: the kit's session state folder.
 *
 * Its `literals` list every area in the order a refusal looks at them.
 */
export const ProtectedAreaSchema = Schema.Literals(['config', 'settings', 'pluginHooks', 'state']);

/**
 * One area self-protection guards.
 */
export type ProtectedArea = typeof ProtectedAreaSchema.Type;

/**
 * The places of the areas, as absolute paths.
 */
export interface ProtectedPlaces {
  /**
   * The configuration's files.
   */
  readonly config: readonly string[];
  /**
   * The `hooks/hooks.json` of the plugin that runs the hook; any `hooks/hooks.json` is matched too.
   */
  readonly pluginHooks: readonly string[];
  /**
   * The settings files of the project and of the user; a settings file is matched by its name in any `.claude` folder
   * too.
   */
  readonly settings: readonly string[];
  /**
   * The state folders of the session's working copy and of the temporary folder; a `harness-kit` folder in any git dir
   * is matched too.
   */
  readonly state: readonly string[];
}

/**
 * A file an editing tool would write: its absolute path, and how it is written (`the Write tool`).
 */
export interface FileWrite {
  readonly form: string;
  readonly path: string;
}

/**
 * A write into a protected area: the area and the write.
 */
export interface ProtectedWrite {
  readonly area: ProtectedArea;
  readonly write: FileWrite;
}

/**
 * Any number of segments, none included.
 */
const ANY_DEPTH = PathSegment.AnyDepth();

/**
 * The paths that reach Claude Code's settings wherever they lie: a settings file in any `.claude` folder.
 */
const SETTINGS_PATTERNS = [patternSegments('**/.claude/settings.json'), patternSegments('**/.claude/settings.local.json')];

/**
 * The paths that reach a plugin's hooks wherever they lie: any `hooks/hooks.json`.
 */
const PLUGIN_HOOKS_PATTERNS = [patternSegments('**/hooks/hooks.json')];

/**
 * The paths that reach the kit's state wherever it lies: a `harness-kit` folder in a git dir, `.git/harness-kit` or a
 * linked worktree's `.git/worktrees/<name>/harness-kit`, and everything in it.
 */
const STATE_PATTERNS = [patternSegments('**/.git/harness-kit/**'), patternSegments('**/.git/worktrees/*/harness-kit/**')];

/**
 * The paths of an area for its places, as segments that may hold wildcards.
 */
const areaPaths = (places: ProtectedPlaces, area: ProtectedArea): readonly (readonly PathSegment[])[] => {
  return Match.value(area).pipe(
    Match.when('config', () => {
      return Array.map(places.config, nameSegments);
    }),
    Match.when('settings', () => {
      return [...SETTINGS_PATTERNS, ...Array.map(places.settings, nameSegments)];
    }),
    Match.when('pluginHooks', () => {
      return [...PLUGIN_HOOKS_PATTERNS, ...Array.map(places.pluginHooks, nameSegments)];
    }),
    Match.when('state', () => {
      return [
        ...STATE_PATTERNS,
        ...Array.map(places.state, (folder) => {
          return [...nameSegments(folder), ANY_DEPTH];
        }),
      ];
    }),
    Match.exhaustive,
  );
};

/**
 * The first of the given writes that reaches one of the guarded areas, with the area; none when every write stays out
 * of them. Each path is read as written, whatever characters it holds.
 */
export const protectedWrite = (places: ProtectedPlaces, guarded: readonly ProtectedArea[], writes: readonly FileWrite[]): Option.Option<ProtectedWrite> => {
  return Array.findFirst(writes, (write) => {
    const written = nameSegments(write.path);

    return pipe(
      Array.findFirst(guarded, (area) => {
        return Array.some(areaPaths(places, area), (segments) => {
          return segmentsMeet(written, segments);
        });
      }),
      Option.map((area) => {
        return {
          area,
          write,
        };
      }),
    );
  });
};
