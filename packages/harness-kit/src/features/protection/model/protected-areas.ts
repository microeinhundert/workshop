import { Array, Boolean, Function, Match, Option, pipe, Predicate, Schema, String } from 'effect';

/**
 * What self-protection guards, each of which a configuration may switch off:
 *
 * - `config`: the harness configuration's files, every one of its `extend` chain, and the allow files its overrides
 *   name.
 * - `settings`: Claude Code's settings (`.claude/settings.json` and `.claude/settings.local.json`), which register the
 *   hooks.
 * - `pluginHooks`: a plugin's `hooks/hooks.json`, which registers a plugin's hooks.
 * - `state`: the kit's session state folder.
 */
export const ProtectedAreaSchema = Schema.Literals(['config', 'settings', 'pluginHooks', 'state']);

/**
 * One area self-protection guards.
 */
export type ProtectedArea = typeof ProtectedAreaSchema.Type;

/**
 * Every area self-protection guards, in the order a refusal looks at them.
 */
export const PROTECTED_AREAS = ProtectedAreaSchema.literals;

/**
 * The places of the areas, as absolute paths:
 *
 * - `config`: the configuration's files.
 * - `settings`: the settings files of the project and of the user, which a removal of a folder holding them reaches; a
 *   settings file is matched by its name in any `.claude` folder too.
 * - `pluginHooks`: the `hooks/hooks.json` of the plugin that runs the hook; any `hooks/hooks.json` is matched too.
 * - `state`: the state folders of the session's working copy and of the temporary folder; a `harness-kit` folder in any
 *   git dir is matched too.
 */
export interface ProtectedPlaces {
  readonly config: readonly string[];
  readonly pluginHooks: readonly string[];
  readonly settings: readonly string[];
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
 * The names of Claude Code's settings files in a `.claude` folder.
 */
const SETTINGS_FILES = ['settings.json', 'settings.local.json'];

/**
 * A kit state folder in a git dir: `.git/harness-kit`, or a linked worktree's `.git/worktrees/<name>/harness-kit`.
 */
const GIT_STATE_FOLDER = /\/\.git\/(?:worktrees\/[^/]+\/)?harness-kit(?:\/|$)/u;

/**
 * The segments of an absolute path.
 */
const segments = (path: string) => {
  return pipe(path, String.split('/'), Array.filter(String.isNonEmpty));
};

/**
 * The last segment of a path, and the one before it.
 */
const lastTwo = (path: string) => {
  const parts = segments(path);

  return {
    folder: Option.getOrElse(Array.get(parts, parts.length - 2), Function.constant('')),
    name: Option.getOrElse(Array.last(parts), Function.constant('')),
  };
};

/**
 * Whether a path is the given folder or lies in it.
 */
const within = (folder: string) => {
  return (path: string) => {
    return path === folder || pipe(path, String.startsWith(`${pipe(folder, String.replace(/\/+$/u, ''))}/`));
  };
};

/**
 * Whether a write reaches one of the given places: names it, or, for a removal, names a folder that holds it.
 */
const reaches = (write: FileWrite, places: readonly string[]) => {
  return Array.some(places, (place) => {
    if (place === write.path) {
      return true;
    }

    return write.removal && within(write.path)(place);
  });
};

/**
 * Whether a write reaches Claude Code's settings: a settings file in a `.claude` folder, or, for a removal, a `.claude`
 * folder or a folder holding one of the given settings files.
 */
const reachesSettings = (write: FileWrite, places: readonly string[]) => {
  const { folder, name } = lastTwo(write.path);
  const settingsFile = folder === '.claude' && Array.contains(SETTINGS_FILES, name);
  const settingsFolder = write.removal && name === '.claude';

  return Boolean.some([settingsFile, settingsFolder, reaches(write, places)]);
};

/**
 * Whether a write reaches a plugin's hooks: a `hooks/hooks.json`, or one of the given ones.
 */
const reachesPluginHooks = (write: FileWrite, places: readonly string[]) => {
  const { folder, name } = lastTwo(write.path);

  if (folder === 'hooks' && name === 'hooks.json') {
    return true;
  }

  return reaches(write, places);
};

/**
 * Whether a write reaches the kit's state: a path in a state folder of a git dir or in one of the given ones, or, for a
 * removal, a folder that holds one of them.
 */
const reachesState = (write: FileWrite, places: readonly string[]) => {
  const inPlace = Array.some(places, (place) => {
    return within(place)(write.path);
  });

  return Boolean.some([GIT_STATE_FOLDER.test(write.path), inPlace, reaches(write, places)]);
};

/**
 * Whether a write reaches the given area.
 */
const reachesArea = (places: ProtectedPlaces, write: FileWrite) => {
  return (area: ProtectedArea) => {
    return Match.value(area).pipe(
      Match.when('config', () => {
        return reaches(write, places.config);
      }),
      Match.when('settings', () => {
        return reachesSettings(write, places.settings);
      }),
      Match.when('pluginHooks', () => {
        return reachesPluginHooks(write, places.pluginHooks);
      }),
      Match.when('state', () => {
        return reachesState(write, places.state);
      }),
      Match.exhaustive,
    );
  };
};

/**
 * The first of the given writes that reaches one of the guarded areas, with the area; none when every write stays out
 * of them.
 */
export const protectedWrite = (places: ProtectedPlaces, guarded: readonly ProtectedArea[], writes: readonly FileWrite[]): Option.Option<ProtectedWrite> => {
  return Array.findFirst(writes, (write) => {
    return pipe(
      Array.findFirst(guarded, reachesArea(places, write)),
      Option.map((area) => {
        return {
          area,
          write,
        };
      }),
    );
  });
};

/**
 * The text that names a protected area's places: the configuration's file names, the settings and plugin hook paths,
 * and the state folder.
 */
const areaMentions = (places: ProtectedPlaces, area: ProtectedArea) => {
  return Match.value(area).pipe(
    Match.when('config', () => {
      return Array.map(places.config, (file) => {
        return lastTwo(file).name;
      });
    }),
    Match.when('settings', () => {
      return ['.claude/settings'];
    }),
    Match.when('pluginHooks', () => {
      return ['hooks/hooks.json'];
    }),
    Match.when('state', () => {
      return ['harness-kit'];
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
 * Whether the text of a target a substitution builds names a protected area's places in pieces: every segment of one
 * of its mentions appears in it (`.claude` and `settings` for `$(dirname .claude/x)/settings.json`), since the
 * substitution may print any part of the path.
 */
export const mentionsAreaInPieces = (places: ProtectedPlaces, text: string) => {
  /**
   * Whether every segment of a mention appears in the text.
   */
  const piecesIn = (mention: string) => {
    return pipe(
      mention,
      String.split('/'),
      Array.filter(String.isNonEmpty),
      Array.every((segment) => {
        return pipe(text, String.includes(segment));
      }),
    );
  };

  return (area: ProtectedArea) => {
    return Array.some(areaMentions(places, area), pipe(String.isNonEmpty, Predicate.and(piecesIn)));
  };
};
