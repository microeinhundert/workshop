import { Array, Match, Option, pipe, Schema, String } from 'effect';

import { mentionNamesPlace, standsAsName } from '#src/features/protection/model/place-mentions.ts';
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
   * The settings files of the project and of the user, which a removal of a folder holding them reaches; a settings
   * file is matched by its name in any `.claude` folder too.
   */
  readonly settings: readonly string[];
  /**
   * The state folders of the session's working copy and of the temporary folder; a `harness-kit` folder in any git dir
   * is matched too.
   */
  readonly state: readonly string[];
}

/**
 * A file a command or a tool would change: its absolute path, how it is changed (`a > redirection`, `cp`), and whether
 * it is removed or moved away, which a folder that holds a protected file does too.
 */
export interface FileWrite {
  readonly form: string;
  readonly path: string;
  readonly removal: boolean;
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
 * A path an area holds, as segments that may hold wildcards: one a write reaches by naming it, or a folder only a
 * removal reaches.
 */
interface AreaPath {
  /**
   * Whether a removal of a folder holding the path reaches it too, as a write that names it does.
   */
  readonly held: boolean;
  /**
   * Whether the path is a folder only a removal reaches.
   */
  readonly removal: boolean;
  readonly segments: readonly PathSegment[];
}

/**
 * A path an area holds, which a write reaches by naming it, or a removal by naming a folder that holds it when `held`.
 */
const areaPath = (segments: readonly PathSegment[], held: boolean): AreaPath => {
  return {
    held,
    removal: false,
    segments,
  };
};

/**
 * The given places, each reached by a write naming it and by a removal of a folder that holds it.
 */
const placePaths = (places: readonly string[]) => {
  return Array.map(places, (place) => {
    return areaPath(nameSegments(place), true);
  });
};

/**
 * The given folders, each reached by a write into it and by a removal of a folder that holds it.
 */
const folderPaths = (folders: readonly string[]) => {
  return Array.flatMap(folders, (folder) => {
    return [areaPath([...nameSegments(folder), ANY_DEPTH], false), areaPath(nameSegments(folder), true)];
  });
};

/**
 * The paths that reach Claude Code's settings wherever they lie: a settings file in any `.claude` folder, and, for a
 * removal, a `.claude` folder.
 */
const SETTINGS_PATTERNS: readonly AreaPath[] = [
  areaPath(patternSegments('**/.claude/settings.json'), false),
  areaPath(patternSegments('**/.claude/settings.local.json'), false),
  {
    held: false,
    removal: true,
    segments: patternSegments('**/.claude'),
  },
];

/**
 * The paths that reach a plugin's hooks wherever they lie: any `hooks/hooks.json`.
 */
const PLUGIN_HOOKS_PATTERNS: readonly AreaPath[] = [areaPath(patternSegments('**/hooks/hooks.json'), false)];

/**
 * The paths that reach the kit's state wherever it lies: a `harness-kit` folder in a git dir, `.git/harness-kit` or a
 * linked worktree's `.git/worktrees/<name>/harness-kit`, and everything in it.
 */
const STATE_PATTERNS: readonly AreaPath[] = [areaPath(patternSegments('**/.git/harness-kit/**'), false), areaPath(patternSegments('**/.git/worktrees/*/harness-kit/**'), false)];

/**
 * The paths of an area, for its places.
 */
const areaPaths = (places: ProtectedPlaces, area: ProtectedArea): readonly AreaPath[] => {
  return Match.value(area).pipe(
    Match.when('config', () => {
      return placePaths(places.config);
    }),
    Match.when('settings', () => {
      return [...SETTINGS_PATTERNS, ...placePaths(places.settings)];
    }),
    Match.when('pluginHooks', () => {
      return [...PLUGIN_HOOKS_PATTERNS, ...placePaths(places.pluginHooks)];
    }),
    Match.when('state', () => {
      return [...STATE_PATTERNS, ...folderPaths(places.state)];
    }),
    Match.exhaustive,
  );
};

/**
 * Whether a write, as the segments of its path, may reach one of an area's paths: name it, or, for a removal, name a
 * folder that holds it (`held`) or a folder only a removal reaches.
 */
const reachesPath = (written: readonly PathSegment[], removal: boolean) => {
  return ({ held, removal: removalOnly, segments }: AreaPath) => {
    if (removalOnly && !removal) {
      return false;
    }

    if (segmentsMeet(written, segments)) {
      return true;
    }

    if (!removal || !held) {
      return false;
    }

    return segmentsMeet([...written, ANY_DEPTH], segments);
  };
};

/**
 * The first of some writes that may reach one of the guarded areas, with the area, each path read into segments by
 * `segmentsOf`; none when every write stays out of them. The areas' paths are read once per call, not per write.
 */
const firstReaching = (segmentsOf: (path: string) => readonly PathSegment[]) => {
  return (places: ProtectedPlaces, guarded: readonly ProtectedArea[], writes: readonly FileWrite[]): Option.Option<ProtectedWrite> => {
    const paths = Array.map(guarded, (area) => {
      return {
        area,
        paths: areaPaths(places, area),
      };
    });

    return Array.findFirst(writes, (write) => {
      const reaches = reachesPath(segmentsOf(write.path), write.removal);

      return pipe(
        Array.findFirst(paths, ({ paths: held }) => {
          return Array.some(held, reaches);
        }),
        Option.map(({ area }) => {
          return {
            area,
            write,
          };
        }),
      );
    });
  };
};

/**
 * The first of the given writes that reaches one of the guarded areas, with the area; none when every write stays out
 * of them. Each path is read as written, whatever characters it holds.
 */
export const protectedWrite = firstReaching(nameSegments);

/**
 * The first of the given writes whose path is a pattern the shell expands (`rm dist/*`, `tee .claude/{a,b}.json`)
 * that may reach one of the guarded areas, with the area; none when no name it may expand to lies in them.
 */
export const patternWrite = firstReaching(patternSegments);

/**
 * The text that names a protected area's places: the configuration's file names, the settings and plugin hook paths,
 * and the state folder, which lies in a git dir (`git/harness-kit`, whose segments `mentionedInPieces` looks for
 * apart, each as a whole name).
 */
const areaMentions = (places: ProtectedPlaces, area: ProtectedArea) => {
  return Match.value(area).pipe(
    Match.when('config', () => {
      return Array.map(places.config, (file) => {
        return pipe(file, String.split('/'), Array.lastNonEmpty);
      });
    }),
    Match.when('settings', () => {
      return ['.claude/settings'];
    }),
    Match.when('pluginHooks', () => {
      return ['hooks/hooks.json'];
    }),
    Match.when('state', () => {
      // Not the bare folder name: `harness-kit` is also the name of the kit's own package folders and of scratch
      // folders named after a branch, which no git dir holds (#1352). A text that builds a path to a git dir names
      // `git` (`.git`, `git rev-parse --git-dir`).
      return ['git/harness-kit'];
    }),
    Match.exhaustive,
  );
};

/**
 * Whether raw command text names a protected area's places, for a command the parser cannot read: the
 * configuration's file names, the settings and plugin hook paths, and the state folder.
 */
export const mentionsArea = (places: ProtectedPlaces, raw: string) => {
  return (area: ProtectedArea) => {
    return Array.some(areaMentions(places, area), (mention) => {
      return String.isNonEmpty(mention) && pipe(raw, String.includes(mention));
    });
  };
};

/**
 * Whether the text of a target holds a segment of a mention of an area's places: a segment of the state folder's
 * `git/harness-kit` only as a whole name (`standsAsName`), since `git` is part of names such as `github` and
 * `harness-kit` of names such as `harness-kit-notes` (#1926); a segment of the other areas anywhere, since a
 * substitution may print any part of a name (`settings` of `settings.json`).
 */
const holdsSegment = (text: string, area: ProtectedArea) => {
  return (segment: string) => {
    if (area !== 'state') {
      return pipe(text, String.includes(segment));
    }

    return standsAsName(text, segment);
  };
};

/**
 * The first mention of a protected area's places whose every segment appears in the text of a target an expansion or a
 * substitution builds (`.claude` and `settings` for `$(dirname .claude/x)/settings.json`), since the substitution may
 * print any part of the path; none when the text names no place of the area. A segment of the state folder counts
 * only as a whole name (`holdsSegment`).
 */
export const mentionedInPieces = (places: ProtectedPlaces, text: string, area: ProtectedArea) => {
  return Array.findFirst(areaMentions(places, area), (mention) => {
    return String.isNonEmpty(mention) && pipe(mention, String.split('/'), Array.filter(String.isNonEmpty), Array.every(holdsSegment(text, area)));
  });
};

/**
 * The text that names a protected area's places in code an interpreter runs: the absolute paths of its places, the
 * configuration's files by name and by their path from the project folder, the settings and plugin hook paths, and the
 * state folder inside a git dir.
 */
const codeMentions = (places: ProtectedPlaces, project: string, area: ProtectedArea) => {
  return Match.value(area).pipe(
    Match.when('config', () => {
      return Array.flatMap(places.config, (file) => {
        const relative = pipe(file, String.startsWith(`${project}/`)) ? [pipe(file, String.slice(project.length + 1))] : [];

        return [file, ...relative, pipe(file, String.split('/'), Array.lastNonEmpty)];
      });
    }),
    Match.when('settings', () => {
      return [...places.settings, '.claude/settings.json', '.claude/settings.local.json'];
    }),
    Match.when('pluginHooks', () => {
      return [...places.pluginHooks, 'hooks/hooks.json'];
    }),
    Match.when('state', () => {
      return [...places.state, '.git/harness-kit'];
    }),
    Match.exhaustive,
  );
};

/**
 * Where code an interpreter runs is checked: the guarded areas, their places and the project folder.
 */
export interface CodeScope {
  readonly guarded: readonly ProtectedArea[];
  readonly places: ProtectedPlaces;
  readonly project: string;
}

/**
 * The files of an area whose places are exact files: the configuration's; none for an area whose places lie in any
 * folder.
 */
const exactFiles = (places: ProtectedPlaces, area: ProtectedArea) => {
  return Option.liftPredicate(places.config, () => {
    return area === 'config';
  });
};

/**
 * The first place of a guarded area that code an interpreter runs names (`codeMentions`) where it may be that place
 * (`namesPlace`), with the area; none when it names none. The code is not read for what it does: a name that may be the
 * place is a mention, in a string or a comment, whether or not the code writes there.
 */
export const codeMention = ({ guarded, places, project }: CodeScope, code: string) => {
  return Array.findFirst(guarded, (area) => {
    return Array.findFirst(codeMentions(places, project, area), (mention) => {
      if (!String.isNonEmpty(mention) || !mentionNamesPlace(code, mention, exactFiles(places, area))) {
        return Option.none();
      }

      return Option.some({
        area,
        mention,
      });
    });
  });
};
