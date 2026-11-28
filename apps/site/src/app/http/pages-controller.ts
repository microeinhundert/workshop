import { Effect, Option } from 'effect';
import { createController } from 'remix/router';

import { requireChatGptUser } from '#src/app/http/chatgpt-identity.ts';
import { renderEffectUiPage } from '#src/app/http/effect-ui-pages.ts';
import { type FrontendOptions, type PageRequest, userAction } from '#src/app/http/user-action.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The Effect UI page of the requested URL, whose route decodes the page's address and query; the route parameters the
 * Remix router matched are left to it.
 */
const studioPage = (page: PageRequest) => {
  return renderEffectUiPage(page);
};

/**
 * The connection page at the form's action, showing the server's rejection of a posted key with its status.
 */
export const rejectedConnectionPage = Effect.fnUntraced(function* (page: PageRequest, message: string, status: number) {
  return yield* renderEffectUiPage(
    page,
    Option.some({
      message,
      status,
    }),
  );
});

/**
 * The controller of the Studio pages, which only signed-in users may open.
 */
export const pagesController = (options: FrontendOptions) => {
  const { pages } = studioRoutes;

  return createController(pages, {
    actions: {
      connection: userAction(options, pages.connection, studioPage),
      group: userAction(options, pages.group, studioPage),
      groups: userAction(options, pages.groups, studioPage),
      home: userAction(options, pages.home, studioPage),
      library: userAction(options, pages.library, studioPage),
      result: userAction(options, pages.result, studioPage),
    },
    middleware: [requireChatGptUser],
  });
};
