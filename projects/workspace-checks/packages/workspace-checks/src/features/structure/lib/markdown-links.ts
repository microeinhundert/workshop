import { Array, Function, Match, Option, pipe, Record, String } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import { fileLines } from '#src/features/structure/lib/name-lines.ts';
import type { TextFile } from '#src/shared/model/text-file.ts';

/**
 * What the broken-link check reads: the text files, every tracked path, and the paths it skips (the folders its
 * options name and those of the skills its skills lock lists), each a file or a folder relative to the root.
 */
export interface MarkdownLinksScope {
  readonly files: readonly TextFile[];
  readonly paths: readonly string[];
  /**
   * The paths of the files that exist on disk without being tracked yet (git neither lists nor ignores them), which a
   * link may name only after `git add`.
   */
  readonly skipped: readonly string[];
  readonly untracked: readonly string[];
}

/**
 * A link found in a Markdown file: the line it is on and its target as written.
 */
interface Link {
  readonly line: number;
  readonly target: string;
}

/**
 * The line that opens or closes a fenced code block: up to three spaces, then three or more backticks or tildes.
 */
const FENCE = /^ {0,3}(?<marker>`{3,}|~{3,})/u;

/**
 * An inline code span: a run of backticks up to the next run of the same length.
 */
const CODE_SPAN = /(?<!`)(?<ticks>`+)(?!`).*?(?<!`)\k<ticks>(?!`)/gu;

/**
 * The target of an inline link or image (`](target`), in angle brackets or up to the next space or closing bracket.
 */
const INLINE_LINK = /\]\((?<target><[^>]*>|[^)\s]*)/gu;

/**
 * The target of a reference-style definition (`[label]: target`).
 */
const REFERENCE_DEFINITION = /^ {0,3}\[[^\]]+\]:\s*(?<target><[^>]*>|\S+)/u;

/**
 * A target that starts with a scheme (`https:`, `mailto:`), which names no file of the repository.
 */
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/u;

/**
 * The part of a target after its first `#` or `?`.
 */
const SUFFIX = /[#?].*$/su;

/**
 * The angle brackets that may wrap a target.
 */
const ANGLE_BRACKETS = /^<|>$/gu;

/**
 * The targets written on one line, outside inline code.
 */
const lineTargets = (line: string): readonly string[] => {
  const text = pipe(line, String.replaceAll(CODE_SPAN, ''));

  const inline = pipe(
    [...pipe(text, String.matchAll(INLINE_LINK))],
    Array.flatMapNullishOr((match) => {
      return match.groups?.target;
    }),
  );

  const definition = pipe(
    text,
    String.match(REFERENCE_DEFINITION),
    Option.flatMapNullishOr((match) => {
      return match.groups?.target;
    }),
    Option.toArray,
  );

  return [...inline, ...definition];
};

/**
 * The marker of the fence a line opens or closes, if it is one.
 */
const fenceMarker = (line: string): Option.Option<string> => {
  return pipe(
    line,
    String.match(FENCE),
    Option.flatMapNullishOr((match) => {
      return match.groups?.marker;
    }),
  );
};

/**
 * Whether a marker closes the block another opened: the same character, at least as many times.
 */
const closes = (found: string, opened: string): boolean => {
  return pipe(found, String.startsWith(pipe(opened, String.charAt(0), Option.getOrElse(Function.constant(''))))) && found.length >= opened.length;
};

/**
 * The code block fence open after one more line and the links the line holds: a fence line opens or closes a code
 * block, a line inside one holds no links, and any other line holds its links.
 */
const step = (fence: Option.Option<string>, line: string, index: number): readonly [Option.Option<string>, readonly Link[]] => {
  const marker = fenceMarker(line);

  if (Option.isSome(fence)) {
    return [
      Option.filter(fence, (opened) => {
        return !Option.exists(marker, (found) => {
          return closes(found, opened);
        });
      }),
      [],
    ];
  }

  if (Option.isSome(marker)) {
    return [marker, []];
  }

  const found = Array.map(lineTargets(line), (target) => {
    return {
      line: index + 1,
      target,
    };
  });

  return [fence, found];
};

/**
 * The links of a Markdown text with their lines, leaving out fenced code blocks and inline code.
 */
const linksOf = (text: string): readonly Link[] => {
  const [, links] = Array.mapAccum(String.split(text, '\n'), Option.none<string>(), step);

  return Array.flatten(links);
};

/**
 * The segments of a path below the root that a relative path names from a folder, or none when it climbs out of the
 * root.
 */
export const segmentsFrom = (folder: readonly string[], relative: string): Option.Option<readonly string[]> => {
  return pipe(
    relative,
    String.split('/'),
    Array.reduce(Option.some(folder), (current, segment) => {
      return Option.flatMap(current, (segments) => {
        return Match.value(segment).pipe(
          Match.when('..', () => {
            return Array.init(segments);
          }),
          Match.whenOr('.', '', Function.constant(Option.some(segments))),
          Match.orElse(() => {
            return Option.some(Array.append(segments, segment));
          }),
        );
      });
    }),
  );
};

/**
 * The path, as segments below the repository root, that a target names from the folder of its file, or none when it
 * names no file of the repository: a web or mail link, an anchor, an absolute site path, an empty target, or a path
 * that climbs out of the root (which the second part of the result marks).
 */
const resolved = (file: string, written: string): Option.Option<Option.Option<readonly string[]>> => {
  const target = pipe(written, String.replaceAll(ANGLE_BRACKETS, ''), String.replace(SUFFIX, ''));

  if (String.isEmpty(target) || pipe(target, String.startsWith('/')) || SCHEME.test(target)) {
    return Option.none();
  }

  const decoded = pipe(target, Option.liftThrowable(decodeURIComponent), Option.getOrElse(Function.constant(target)));

  const folder = pipe(file, String.split('/'), Array.dropRight(1));

  return Option.some(segmentsFrom(folder, decoded));
};

/**
 * Whether a path, given as segments, is the root, a file of the listing or a folder that holds one.
 */
const exists = (paths: readonly string[], segments: readonly string[]): boolean => {
  const resolvedPath = Array.join(segments, '/');

  return (
    Array.isReadonlyArrayEmpty(segments) ||
    Array.some(paths, (path) => {
      return path === resolvedPath || pipe(path, String.startsWith(`${resolvedPath}/`));
    })
  );
};

/**
 * Where a missing target would be, for a message: its path from the root, or that it lies outside the repository.
 */
const placeOf = (segments: Option.Option<readonly string[]>): string => {
  return Option.match(segments, {
    onNone: Function.constant('outside the repository'),
    onSome: Array.join('/'),
  });
};

/**
 * A missing target on the lines that link to it.
 */
interface Broken {
  readonly line: number;
  readonly place: string;
  readonly target: string;
  readonly untracked: boolean;
}

/**
 * The finding of one missing target in one file, with every line that links to it.
 */
const targetViolation = (file: string, target: string, found: readonly [Broken, ...Broken[]]): Finding => {
  const lines = Array.map(found, ({ line }) => {
    return line;
  });

  const { place, untracked } = Array.headNonEmpty(found);

  if (untracked) {
    return {
      fix: 'Add it with `git add`, since a file git does not track is left out of every commit.',
      message: `${fileLines(file, lines)} links to ${target}, which exists (${place}) but is not tracked by git.`,
      subject: `${file} links ${target}`,
    };
  }

  return {
    fix: 'Fix the link or the file name.',
    message: `${fileLines(file, lines)} links to ${target}, which does not exist (${place}).`,
    subject: `${file} links ${target}`,
  };
};

/**
 * The broken links of one Markdown file: one finding per target that names a missing path, with the lines it is on.
 */
const brokenIn = (file: TextFile, paths: readonly string[], untracked: readonly string[]): readonly Finding[] => {
  const broken = Array.flatMap(linksOf(file.text), ({ line, target }) => {
    return pipe(
      resolved(file.path, target),
      Option.flatMap((segments) => {
        const present = Option.exists(segments, (found) => {
          return exists(paths, found);
        });

        if (present) {
          return Option.none();
        }

        return Option.some({
          line,
          place: placeOf(segments),
          target,
          untracked: Option.exists(segments, (found) => {
            return exists(untracked, found);
          }),
        });
      }),
      Option.toArray,
    );
  });

  const byTarget = Array.groupBy(broken, ({ target }) => {
    return target;
  });

  return Array.map(Record.toEntries(byTarget), ([target, found]) => {
    return targetViolation(file.path, target, found);
  });
};

/**
 * A path relative to the root without the slashes it may end in.
 */
const TRAILING_SLASHES = /\/+$/u;

/**
 * Whether a path is a skipped one or lies below one; a skip that is empty once its trailing slashes are gone is the
 * repository root, which every path lies below.
 */
export const isSkipped = (path: string, skipped: readonly string[]): boolean => {
  return Array.some(skipped, (written) => {
    const skip = pipe(written, String.replace(TRAILING_SLASHES, ''));

    if (String.isEmpty(skip)) {
      return true;
    }

    return path === skip || pipe(path, String.startsWith(`${skip}/`));
  });
};

/**
 * The relative links of the tracked Markdown files that name a path no tracked file has, leaving out the skipped
 * paths.
 */
export const brokenLinkViolations = (scope: MarkdownLinksScope): readonly Finding[] => {
  const checked = Array.filter(scope.files, ({ path }) => {
    return pipe(path, String.endsWith('.md')) && !isSkipped(path, scope.skipped);
  });

  return Array.flatMap(checked, (file) => {
    return brokenIn(file, scope.paths, scope.untracked);
  });
};
