import { Array, Function, Match, Option, Order, pipe, RegExp, String, Tuple } from 'effect';

import type { ReferenceKind } from '#src/features/references/model/references-options.ts';
import { checkedRegExp, type RegExpText, wrapped } from '#src/shared/model/regexp-text.ts';

/**
 * What the reference scan looks for: the kinds of reference, the pattern of a tracker key (a regular expression without
 * anchors) and the project prefixes a key must start with; without prefixes no tracker key is looked for, so a word
 * such as `UTF-8` is never one.
 */
export interface ReferenceScan {
  readonly keyPattern: RegExpText;
  readonly keyPrefixes: readonly string[];
  readonly kinds: readonly ReferenceKind[];
}

/**
 * A reference found in a reply: the text it was written as and the link paths, any of which in the reply links it.
 */
interface FoundReference {
  readonly at: number;
  readonly links: readonly RegExp[];
  readonly text: string;
}

/**
 * The opening of a fenced code block, ``` or ~~~.
 */
const FENCE = /^\s*(?:`{3,}|~{3,})/u;

/**
 * A quoted line.
 */
const QUOTE = /^\s*>/u;

/**
 * Inline code, a Markdown link's text and target, and a bare URL: none of them is a bare reference.
 */
const NOT_PROSE = /`[^`]*`|\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/gu;

/**
 * Every URL of a reply.
 */
const URL = /https?:\/\/[^\s)>\]]+/gu;

/**
 * `owner/repo#N`.
 */
const OWNER_REPO_NUMBER = /(?<![\w./-])(?<repository>[\w.-]+\/[\w.-]+)#(?<number>[1-9][0-9]*)(?![\w])/gu;

/**
 * `#N`, a number starting 1–9 that follows no letter, digit, `&` or `/`.
 */
const HASH_NUMBER = /(?<![\w&/#])#(?<number>[1-9][0-9]*)(?![\w])/gu;

/**
 * `PR N` and `pull request N`.
 */
const PR_WORD_NUMBER = /\b(?:PR|[Pp]ull request) (?<number>[1-9][0-9]*)(?![\w])/gu;

/**
 * The lines of a reply that are prose: outside fenced code, not quoted, with inline code, links and URLs removed.
 */
const proseLines = (reply: string) => {
  const lines = String.split(reply, '\n');

  const kept = Array.mapAccum(lines, false, (fenced, line) => {
    if (FENCE.test(line)) {
      return [!fenced, Option.none<string>()];
    }

    if (fenced || QUOTE.test(line)) {
      return [fenced, Option.none<string>()];
    }

    return [fenced, Option.some(pipe(line, String.replaceAll(NOT_PROSE, ' ')))];
  });

  return Array.getSomes(Tuple.get(kept, 1));
};

/**
 * Every match of a pattern with the global flag in a text, with its position and named groups.
 */
const matchesOf = (pattern: RegExp, text: string) => {
  return pipe(text, String.matchAll(pattern), Array.fromIterable);
};

/**
 * A named group of a match, the empty text when it took no part.
 */
const groupOf = (match: RegExpMatchArray, name: string) => {
  return match.groups?.[name] ?? '';
};

/**
 * A link path that ends where a number ends, so `/pull/3` never links `#33`.
 */
const numberPath = (path: string, number: string) => {
  return new RegExp.RegExp(`${RegExp.escape(path)}/${RegExp.escape(number)}(?![0-9])`, 'u');
};

/**
 * The project of a tracker key: the text before its last dash.
 */
const keyProject = (key: string) => {
  return pipe(
    key,
    String.lastIndexOf('-'),
    Option.match({
      onNone: Function.constant(key),
      onSome: (dash) => {
        return pipe(key, String.slice(0, dash));
      },
    }),
  );
};

/**
 * The tracker keys of a line whose project is listed, not followed by `-<digit>` (as a sprint name is).
 */
const trackerKeys = (line: string, scan: ReferenceScan): readonly FoundReference[] => {
  if (!Array.isReadonlyArrayNonEmpty(scan.keyPrefixes)) {
    return [];
  }

  const key = wrapped(scan.keyPattern, (text) => {
    return `(?<![\\w/-])(?:${text})(?![\\w]|-[0-9])`;
  });

  const pattern = checkedRegExp(key, 'g');

  const listed = Array.filter(matchesOf(pattern, line), (match) => {
    return Array.contains(scan.keyPrefixes, keyProject(match[0]));
  });

  return Array.map(listed, (match): FoundReference => {
    return {
      at: match.index ?? 0,
      links: [new RegExp.RegExp(`/browse/${RegExp.escape(match[0])}(?![0-9])`, 'u')],
      text: match[0],
    };
  });
};

/**
 * The numbers of another repository in a line, linked by that repository's pull request or issue URL.
 */
const otherRepositoryNumbers = (line: string): readonly FoundReference[] => {
  return Array.map(matchesOf(OWNER_REPO_NUMBER, line), (match): FoundReference => {
    const repository = groupOf(match, 'repository');
    const number = groupOf(match, 'number');

    return {
      at: match.index ?? 0,
      links: [numberPath(`/${repository}/pull`, number), numberPath(`/${repository}/issues`, number)],
      text: match[0],
    };
  });
};

/**
 * The numbers of this repository a pattern finds in a line, linked by any pull request or issue URL of that number.
 */
const numbers = (line: string, pattern: RegExp): readonly FoundReference[] => {
  return Array.map(matchesOf(pattern, line), (match): FoundReference => {
    const number = groupOf(match, 'number');

    return {
      at: match.index ?? 0,
      links: [numberPath('/pull', number), numberPath('/issues', number)],
      text: match[0],
    };
  });
};

/**
 * The references of one kind in a line.
 */
const referencesOfKind = (line: string, kind: ReferenceKind, scan: ReferenceScan): readonly FoundReference[] => {
  return Match.value(kind).pipe(
    Match.when('tracker_key', () => {
      return trackerKeys(line, scan);
    }),
    Match.when('owner_repo_number', () => {
      return otherRepositoryNumbers(line);
    }),
    Match.when('hash_number', () => {
      return numbers(line, HASH_NUMBER);
    }),
    Match.when('pr_word_number', () => {
      return numbers(line, PR_WORD_NUMBER);
    }),
    Match.exhaustive,
  );
};

/**
 * The references a reply holds bare, each once, in the order they first appear: a reference written in prose (outside
 * fenced code, inline code and quotes) whose link appears nowhere in the reply, a Markdown link's target or a bare URL
 * alike. A reference linked once may be named bare again.
 */
export const bareReferences = (reply: string, scan: ReferenceScan): readonly string[] => {
  const urls = Array.map(matchesOf(URL, reply), (match) => {
    return match[0];
  });

  const found = Array.flatMap(proseLines(reply), (line) => {
    const inLine = Array.flatMap(scan.kinds, (kind) => {
      return referencesOfKind(line, kind, scan);
    });

    return Array.sortWith(
      inLine,
      (reference) => {
        return reference.at;
      },
      Order.Number,
    );
  });

  const bare = Array.filter(found, (reference) => {
    return !Array.some(urls, (url) => {
      return Array.some(reference.links, (link) => {
        return link.test(url);
      });
    });
  });

  return Array.dedupe(
    Array.map(bare, (reference) => {
      return reference.text;
    }),
  );
};
