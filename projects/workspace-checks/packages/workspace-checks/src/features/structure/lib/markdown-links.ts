import { Array, Function, Option, pipe, Record, String } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import { undefinedReferences } from '#src/features/structure/lib/markdown-references.ts';
import { type TextLine, textLines } from '#src/features/structure/lib/markdown-text.ts';
import { fileLines } from '#src/features/structure/lib/name-lines.ts';
import { segmentsFrom } from '#src/shared/lib/path-segments.ts';
import type { TextFile } from '#src/shared/model/text-file.ts';

/**
 * What the broken-link check reads: the text files, every tracked path, and the paths it skips (the folders its options
 * name and those of the skills its skills lock lists), each a file or a folder relative to the root.
 */
interface MarkdownLinksScope {
  /**
   * The endings of the files whose links are checked, each with its dot.
   */
  readonly extensions: readonly string[];
  readonly files: readonly TextFile[];
  readonly paths: readonly string[];
  /**
   * The addresses under which the repository's own files are read on
   * the web: a link below one names a file by its path from the root.
   */
  readonly repositoryUrls: readonly string[];
  /**
   * The paths of the files that exist on disk without being tracked yet (git
   * neither lists nor ignores them), which a link may name only after `git add`.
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
 * The target of an inline link or image (`](target`), in angle brackets or up to the next space or closing bracket.
 */
const INLINE_LINK = /\]\((?<target><[^>]*>|[^)\s]*)/gu;

/**
 * The target of a reference-style definition (`[label]: target`).
 */
const REFERENCE_DEFINITION = /^ {0,3}\[[^\]]+\]:\s*(?<target><[^>]*>|\S+)/u;

/**
 * The target of an HTML link or of a file an HTML tag shows, written on one line: in double or in single quotes.
 */
const HTML_LINK = /<(?:a|audio|img|source|video)\s(?:[^>]*\s)?(?:href|src)=(?:"(?<double>[^"]*)"|'(?<single>[^']*)')/giu;

/**
 * A target that starts with a scheme (`https:`, `mailto:`), which names no file of the repository.
 */
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/u;

/**
 * The part of a target after its first `#` or `?`.
 */
const SUFFIX = /[#?].*$/su;

/**
 * The slashes a path or an address may end in.
 */
const TRAILING_SLASHES = /\/+$/u;

/**
 * The angle brackets that may wrap a target.
 */
const ANGLE_BRACKETS = /^<|>$/gu;

/**
 * The targets written on one line, given without its inline code.
 */
const lineTargets = (text: string): readonly string[] => {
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

  const html = pipe(
    [...pipe(text, String.matchAll(HTML_LINK))],
    Array.flatMapNullishOr((match) => {
      return match.groups?.double ?? match.groups?.single;
    }),
  );

  return [...inline, ...definition, ...html];
};

/**
 * The links of a Markdown text with their lines.
 */
const linksOf = (lines: readonly TextLine[]): readonly Link[] => {
  return Array.flatMap(lines, ({ line, text }) => {
    return Array.map(lineTargets(text), (target) => {
      return {
        line,
        target,
      };
    });
  });
};

/**
 * The path from the root that a web address of one of the repository's own files names, none for any other target.
 */
const ownPath = (target: string, repositoryUrls: readonly string[]): Option.Option<string> => {
  return Array.findFirst(repositoryUrls, (written) => {
    const url = `${pipe(written, String.replace(TRAILING_SLASHES, ''))}/`;

    if (!pipe(target, String.startsWith(url))) {
      return Option.none();
    }

    return Option.some(pipe(target, String.slice(url.length)));
  });
};

/**
 * The path, as segments below the repository root, that a target names from the folder of
 * its file, or none when it names no file of the repository: a web link that is no address
 * of the repository's own files, a mail link, an anchor, an absolute site path, an empty
 * target, or a path that climbs out of the root (which the second part of the result marks).
 */
const resolved = (file: string, written: string, repositoryUrls: readonly string[]): Option.Option<Option.Option<readonly string[]>> => {
  const address = pipe(written, String.replaceAll(ANGLE_BRACKETS, ''), String.replace(SUFFIX, ''));
  const own = ownPath(address, repositoryUrls);
  const target = Option.getOrElse(own, Function.constant(address));

  if (String.isEmpty(target) || pipe(target, String.startsWith('/')) || SCHEME.test(target)) {
    return Option.none();
  }

  const decoded = pipe(target, Option.liftThrowable(decodeURIComponent), Option.getOrElse(Function.constant(target)));

  const folder = Option.isSome(own) ? Array.empty<string>() : pipe(file, String.split('/'), Array.dropRight(1));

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
 * A link whose target names a missing path, none for a target that is there or that names no file of the repository.
 */
const brokenLink = (file: string, { line, target }: Link, { paths, repositoryUrls, untracked }: MarkdownLinksScope): Option.Option<Broken> => {
  return pipe(
    resolved(file, target, repositoryUrls),
    Option.filter((segments) => {
      return !Option.exists(segments, (found) => {
        return exists(paths, found);
      });
    }),
    Option.map((segments) => {
      return {
        line,
        place: placeOf(segments),
        target,
        untracked: Option.exists(segments, (found) => {
          return exists(untracked, found);
        }),
      };
    }),
  );
};

/**
 * The broken links of one Markdown file: one finding per target that names a
 * missing path and per label without a definition, with the lines it is on.
 */
const brokenIn = (file: TextFile, scope: MarkdownLinksScope): readonly Finding[] => {
  const lines = textLines(file.text);

  const broken = Array.flatMap(linksOf(lines), (link) => {
    return Option.toArray(brokenLink(file.path, link, scope));
  });

  const byTarget = Array.groupBy(broken, ({ target }) => {
    return target;
  });

  const targets = Array.map(Record.toEntries(byTarget), ([target, found]) => {
    return targetViolation(file.path, target, found);
  });

  return [...targets, ...undefinedReferences(file.path, lines)];
};

/**
 * Whether a path is a skipped one or lies below one; a skip that is empty once its
 * trailing slashes are gone is the repository root, which every path lies below.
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
 * The links of the tracked Markdown files that name a path no tracked file
 * has, or a label their file does not define, leaving out the skipped paths.
 */
export const brokenLinkViolations = (scope: MarkdownLinksScope): readonly Finding[] => {
  const checked = Array.filter(scope.files, ({ path }) => {
    const isChecked = Array.some(scope.extensions, (extension) => {
      return pipe(path, String.endsWith(extension));
    });

    return isChecked && !isSkipped(path, scope.skipped);
  });

  return Array.flatMap(checked, (file) => {
    return brokenIn(file, scope);
  });
};
