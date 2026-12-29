import type { TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, Function, pipe, Record, Result } from 'effect';
import { Url } from 'effect/http';

import { askedState } from '#src/features/web-links/api/link-requests.ts';
import { type JudgedLink, type WebLink, webLinks } from '#src/features/web-links/model/web-links.ts';

/**
 * How many hosts are asked at once. The links of one host are asked
 * one after the other, so that no site takes the run for an attack.
 */
const HOSTS_AT_ONCE = 16;

/**
 * The host of an address, and the address itself where it has none to read.
 */
const hostOf = ({ url }: WebLink): string => {
  return pipe(
    Url.fromString(url),
    Result.map(({ host }) => {
      return host;
    }),
    Result.getOrElse(Function.constant(url)),
  );
};

/**
 * Asks the address of one link.
 */
const judgedLink = Effect.fnUntraced(function* (link: WebLink) {
  const state = yield* askedState(link.url);

  const judged: JudgedLink = {
    ...link,
    state,
  };

  return judged;
});

/**
 * Asks the address of every web link of the documents once, and gives each link with what it answered.
 */
export const judgedLinks = Effect.fn('judgedLinks')(function* (files: readonly TextFile[]) {
  const byHost = Array.groupBy(webLinks(files), hostOf);

  const judged = yield* Effect.forEach(
    Record.values(byHost),
    (links) => {
      return Effect.forEach(links, judgedLink, {
        concurrency: 1,
      });
    },
    {
      concurrency: HOSTS_AT_ONCE,
    },
  );

  return Array.flatten(judged);
});
