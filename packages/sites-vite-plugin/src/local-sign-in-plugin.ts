import { Effect } from 'effect';
import type { Connect, Plugin } from 'vite-plus';

import { LOCAL_EMAIL } from '#src/local-account.ts';
import { localSignIn } from '#src/local-sign-in.ts';
import { answer, editHeaders, siteRequest } from '#src/node-request.ts';
import { bareAnswer, SIGN_IN_OUTCOME } from '#src/sign-in-outcome.ts';

/**
 * The middleware that emulates ChatGPT sign-in for every request of the development server. A sign-in cookie that
 * cannot be written is a server error.
 */
const localSignInMiddleware = (secure: boolean): Connect.NextHandleFunction => {
  return (request, response, next) => {
    const outcome = Effect.runSync(
      localSignIn(siteRequest(request), secure).pipe(
        Effect.orElseSucceed(() => {
          return bareAnswer(500);
        }),
      ),
    );

    SIGN_IN_OUTCOME.$match(outcome, {
      Forward: ({ edits }) => {
        editHeaders(request, edits);
        next();
      },
      Respond: ({ headers, status }) => {
        answer(response, status, headers);
      },
    });
  };
};

/**
 * Emulates ChatGPT sign-in during `vp dev`, as the Sites platform provides it in production: the local account signs
 * in at `/signin-with-chatgpt` and out at `/signout-with-chatgpt`, and the application receives its
 * `oai-authenticated-user-*` headers while signed in.
 */
export const localSignInPlugin = (): Plugin => {
  return {
    apply: 'serve',
    configureServer: (server) => {
      server.config.logger.info(`Sites local sign-in: ${LOCAL_EMAIL}`);
      server.middlewares.use(localSignInMiddleware(Boolean(server.config.server.https)));
    },
    name: 'sites-local-sign-in',
  };
};
