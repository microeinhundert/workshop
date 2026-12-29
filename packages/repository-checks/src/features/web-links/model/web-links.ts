import type { TextFile } from '@microeinhundert/workspace-checks';
import { Array, Option, pipe, Record, String } from 'effect';

import { isChangelog, ownDocuments } from '#src/shared/lib/own-documents.ts';
import { proseLines } from '#src/shared/lib/prose-lines.ts';

/**
 * A web address the documents link to, without its section, and each place that links to it (`<path>:<line>`).
 */
export interface WebLink {
  readonly places: readonly string[];
  readonly url: string;
}

/**
 * The web address of an inline link, which may hold one pair of
 * brackets, or of a reference-style definition, without its section.
 */
const WEB_LINK = /(?:\]\(<?|^ {0,3}\[[^\]]+\]:\s*<?)(https?:\/\/(?:[^\s()<>#]|\([^\s()<>#]*\))+)/gu;

/**
 * An inline code span.
 */
const CODE_SPAN = /`[^`]*`/gu;

/**
 * An address nobody serves for the public: the machine's own, a name kept for examples,
 * and this repository, which is private and whose files `broken-link` checks.
 */
const UNSERVED = /^https?:\/\/(?:127\.|localhost\b|(?:[^/]*\.)?example\.(?:com|org|net)\b|github\.com\/microeinhundert\/)/u;

/**
 * The web addresses of the links on a line.
 */
const addressesOn = (text: string): readonly string[] => {
  return pipe(
    text,
    String.replaceAll(CODE_SPAN, ''),
    String.matchAll(WEB_LINK),
    Array.fromIterable,
    Array.flatMapNullishOr((match) => {
      return match[1];
    }),
    Array.filter((url) => {
      return !UNSERVED.test(url);
    }),
  );
};

/**
 * The web addresses the repository's own documents link to outside code blocks,
 * each once with its places. Changelogs and vendored skills are left out.
 */
export const webLinks = (files: readonly TextFile[]): readonly WebLink[] => {
  const documents = Array.filter(ownDocuments(files), ({ path }) => {
    return !isChangelog(path);
  });

  const found = Array.flatMap(documents, ({ path, text }) => {
    return Array.flatMap(proseLines(text), ({ line, text: content }) => {
      return Array.map(addressesOn(content), (url) => {
        return {
          place: `${path}:${line}`,
          url,
        };
      });
    });
  });

  const byUrl = Array.groupBy(found, ({ url }) => {
    return url;
  });

  return Array.map(Record.toEntries(byUrl), ([url, links]) => {
    return {
      places: Array.map(links, ({ place }) => {
        return place;
      }),
      url,
    };
  });
};

/**
 * What an address answered: a page, that there is none, or nothing that
 * tells (a refusal of a program, a fault of the server, no answer in time).
 */
export type LinkState = 'gone' | 'reached' | 'untold';

/**
 * The statuses by which a server says that it has no such page.
 */
const GONE_STATUSES = [404, 410];

/**
 * What a status says of an address. Many sites refuse a program a page they show
 * a person, so only a status that says the page is gone counts against a link.
 */
export const linkState = (status: number): LinkState => {
  if (Array.contains(GONE_STATUSES, status)) {
    return 'gone';
  }

  if (status < 400) {
    return 'reached';
  }

  return 'untold';
};

/**
 * A link with what its address answered.
 */
export interface JudgedLink extends WebLink {
  readonly state: LinkState;
}

/**
 * The links in one state, a line for each place under its address, none where no link is in it.
 */
const section = (title: string, links: readonly JudgedLink[]): Option.Option<string> => {
  if (Array.isReadonlyArrayEmpty(links)) {
    return Option.none();
  }

  const entries = Array.flatMap(links, ({ places, url }) => {
    return [
      `- ${url}`,
      ...Array.map(places, (place) => {
        return `    ${place}`;
      }),
    ];
  });

  return Option.some(Array.join([`${title} (${links.length}):`, ...entries], '\n'));
};

/**
 * What the links answered, as a report: those whose page is gone, those that did not tell, and the count.
 */
export const linkReport = (links: readonly JudgedLink[]): string => {
  /**
   * The links in one state.
   */
  const inState = (state: LinkState) => {
    return Array.filter(links, (link) => {
      return link.state === state;
    });
  };

  const sections = Array.getSomes([section('Gone', inState('gone')), section('Not told, look by hand', inState('untold'))]);

  return Array.join([...sections, `${inState('reached').length} of ${links.length} addresses answered with a page.`], '\n\n');
};
