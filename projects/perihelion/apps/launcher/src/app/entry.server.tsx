import { renderToReadableStream } from 'react-dom/server';
import { type EntryContext, ServerRouter } from 'react-router';

import { contentPolicy } from '#src/app/lib/content-policy.ts';

/**
 * Answers a request for a page, which React Router calls with the page's status and headers. The page's own inline
 * scripts carry a nonce made for this one answer, so the policy that comes with it lets no other inline script run.
 */
const answerPage = (request: Request, status: number, headers: Headers, router: EntryContext): Promise<Response> => {
  const nonce = crypto.randomUUID();

  const page = renderToReadableStream(<ServerRouter context={router} nonce={nonce} url={request.url} />, {
    nonce,
    signal: request.signal,
  });

  headers.set('Content-Security-Policy', contentPolicy(nonce));
  headers.set('Content-Type', 'text/html; charset=utf-8');

  return page.then((body) => {
    return new Response(body, {
      headers,
      status,
    });
  });
};

export default answerPage;
