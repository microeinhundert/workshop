import { Result } from 'effect';
import type { Connect, Plugin } from 'vite-plus';

import { answer, editHeaders, siteRequest } from '#src/features/sign-in/api/node-request.ts';
import { localSignIn } from '#src/features/sign-in/lib/local-sign-in.ts';
import { requireSignInServer, type SignInServer } from '#src/features/sign-in/lib/sign-in-server.ts';
import { LOCAL_EMAIL } from '#src/features/sign-in/model/local-account.ts';
import { SIGN_IN_OUTCOME } from '#src/features/sign-in/model/sign-in-outcome.ts';

/**
 * The middleware that emulates ChatGPT sign-in for every request of the development server.
 */
const localSignInMiddleware = (server: SignInServer): Connect.NextHandleFunction => {
  return (request, response, next) => {
    SIGN_IN_OUTCOME.$match(localSignIn(siteRequest(request), server), {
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
 * `oai-authenticated-user-*` headers while signed in. The sign-in cookies are written once, when the server starts,
 * which fails to start if they cannot be.
 */
export const localSignInPlugin = (): Plugin => {
  return {
    apply: 'serve',
    configureServer: (server) => {
      // The sign-in cookies are written from constant names, values and options, so a failure is a programmer error,
      // a defect that keeps the server from starting.
      const signIn = Result.getOrThrow(requireSignInServer(Boolean(server.config.server.https)));

      server.config.logger.info(`Sites local sign-in: ${LOCAL_EMAIL}`);
      server.middlewares.use(localSignInMiddleware(signIn));
    },
    name: 'sites-local-sign-in',
  };
};
