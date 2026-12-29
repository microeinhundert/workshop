import { answering } from '@microeinhundert/effect-kit';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Console, Effect } from 'effect';
import { Command } from 'effect/cli';
import { FetchHttpClient } from 'effect/http';

import { repositoryDocuments } from '#src/features/web-links/api/repository-documents.ts';
import { judgedLinks } from '#src/features/web-links/lib/judged-links.ts';
import { WebLinksGone } from '#src/features/web-links/lib/web-links-failures.ts';
import { linkReport } from '#src/features/web-links/model/web-links.ts';

/**
 * `web-links`: asks every web page the documents link to, prints those
 * that are gone and those that did not tell, and fails where one is gone.
 */
export const webLinksCommand = Command.make(
  'web-links',
  {},
  Effect.fn('webLinksCommand')(function* () {
    const root = yield* workspaceRoot('.');
    const documents = yield* repositoryDocuments(root);
    const links = yield* judgedLinks(documents);

    yield* Console.log(linkReport(links));

    const { length: count } = Array.filter(links, ({ state }) => {
      return state === 'gone';
    });

    if (count > 0) {
      return yield* WebLinksGone.make({
        count,
      });
    }
  }, answering),
).pipe(Command.withDescription('Ask every web page the documents link to: exits with 0 where none is gone, 1 where one is and 2 where it could not look'), Command.provide(FetchHttpClient.layer));
