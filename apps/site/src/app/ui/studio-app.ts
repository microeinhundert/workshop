import { Command, Head, Router, UiSchema } from '@effect/ui';
import { Html, HtmlHead } from '@effect/ui/html';
import { SkipLink } from '@studio/ui/primitives/skip-link/skip-link.ts';
import { StudioToasts } from '@studio/ui/primitives/toasts/toasts.ts';
import { Function, Option, Predicate, Schema, Struct } from 'effect';

import { type DockPage, StudioDock } from '#src/app/ui/studio-dock/studio-dock.ts';
import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { ConnectionPage } from '#src/features/connections/ui/connection/connection.ts';
import { GroupsPage } from '#src/features/generations/ui/groups-page/groups-page.ts';
import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { LibraryPage } from '#src/features/results/ui/library-page/library-page.ts';

/**
 * What the Studio root is told: the route the Router moved to, and the library page's request that its address name
 * the image its viewer shows, or none.
 */
export const StudioAppMessage = UiSchema.TaggedEnum({
  ChangedRoute: {
    route: StudioRoute,
  },
  RequestedImageLibrary: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
});

/**
 * Props of the Studio root: the route, and the failure the server answered a key form posted without JavaScript with,
 * which the connection page it answers with shows.
 */
export const StudioAppProps = Schema.Struct({
  rejection: Schema.optionalKey(Schema.String),
  route: StudioRoute,
});

/**
 * What the Studio root holds: the route, first from its props and then from every navigation, and the server's
 * rejection of a posted key until the first navigation.
 */
export const StudioAppModel = StudioAppProps;

/**
 * The page of a route no Effect UI page renders yet: the server answers those URLs with the Remix pages, and the
 * browser Router leaves their links to a full page load (`STUDIO_CLIENT_ROUTES`), so this only marks the gap.
 */
const UnportedPage = <Msg>(h: Html.H<Msg>) => {
  return h.main.attr('id', 'main');
};

/**
 * The dock entry a route marks as current: the groups for a group and the groups listing, the connection for its page
 * and the library for every other page.
 */
const dockPageOf = (route: typeof StudioRoute.Type) => {
  return StudioRoute.match(route, {
    Connection: Function.constant<DockPage>('connection'),
    ConnectionAnswer: Function.constant<DockPage>('connection'),
    Group: Function.constant<DockPage>('groups'),
    Groups: Function.constant<DockPage>('groups'),
    Home: Function.constant<DockPage>('library'),
    Library: Function.constant<DockPage>('library'),
    NotFound: Function.constant<DockPage>('library'),
    Result: Function.constant<DockPage>('library'),
  });
};

/**
 * The props of the connection page at the key form's action: the server's rejection of the posted key, if any.
 */
const rejectionProps = (rejection: string | undefined) => {
  return Option.match(Option.fromUndefinedOr(rejection), {
    onNone: Function.constant({}),
    onSome: (message) => {
      return {
        rejection: message,
      };
    },
  });
};

/**
 * A route the library page renders: the root and `/library`, both with the library query in their search.
 */
type LibraryRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Home' | 'Library';
  }
>;

/**
 * Whether a route is a library route.
 */
const isLibraryRoute = (route: typeof StudioRoute.Type): route is LibraryRoute => {
  return Predicate.isTagged(route, 'Home') || Predicate.isTagged(route, 'Library');
};

/**
 * The view of the library page of a library route, keyed by its path, so a change of filter, cursor or open image
 * updates it in place; its requests for the image its address names come up as {@link StudioAppMessage}s.
 */
const libraryPageIn = (h: Html.H<typeof StudioAppMessage.Type>) => {
  return (library: LibraryRoute) => {
    return LibraryPage(h, {
      key: StudioRoute.printPath(library),
      onEmit: {
        RequestedImage: ({ image }) => {
          return StudioAppMessage.RequestedImageLibrary({
            image,
          });
        },
      },
      props: {
        ...Struct.pick(library.search, ['image']),
        query: Struct.omit(library.search, ['image']),
      },
    });
  };
};

/**
 * The page of a route: the library, groups and connection pages keyed by their path, so a new path mounts a fresh
 * page while a search change updates it in place, the connection page with the server's rejection at the key form's action, and
 * the unported page for every route Effect UI does not render yet.
 */
const StudioPage = (h: Html.H<typeof StudioAppMessage.Type>, { rejection, route }: typeof StudioAppModel.Type) => {
  const unported = Function.constant(UnportedPage(h));

  return StudioRoute.match(route, {
    Connection: (connection) => {
      return ConnectionPage(h, {
        key: StudioRoute.printPath(connection),
        props: connection.search,
      });
    },
    ConnectionAnswer: (answer) => {
      return ConnectionPage(h, {
        key: StudioRoute.printPath(answer),
        props: rejectionProps(rejection),
      });
    },
    Group: unported,
    Groups: (groups) => {
      return GroupsPage(h, {
        key: StudioRoute.printPath(groups),
        props: {
          start: groups.search,
        },
      });
    },
    Home: libraryPageIn(h),
    Library: libraryPageIn(h),
    NotFound: unported,
    Result: unported,
  });
};

/**
 * The root of the Effect UI Studio: it holds the route, titles every page "{title} · FLUX Person Compose Studio" in
 * English and renders the route's page between the skip link and the dock that every Studio page shares, followed by
 * the stack of toasts that every update beneath it posts to with `$.send(ToastProvider, Toasts.show(…))`.
 */
export const StudioApp = Html.component({
  message: StudioAppMessage,
  model: StudioAppModel,
  name: 'StudioApp',
  props: StudioAppProps,
}).make({
  head: () => {
    return [
      Head.titleTemplate((title) => {
        return `${title} · FLUX Person Compose Studio`;
      }),
      HtmlHead.lang('en'),
    ];
  },
  init: ($) => {
    return $.props;
  },
  subscriptions: ({ model }) => {
    return [
      Router.subscription(StudioRoute, model.route, (route) => {
        return StudioAppMessage.ChangedRoute({
          route,
        });
      }),
    ];
  },
  update: {
    ChangedRoute: (_$, { route }) => {
      return {
        route,
      };
    },
    RequestedImageLibrary: ($, { image }) => {
      const { route } = $.model;

      if (!isLibraryRoute(route)) {
        return $.model;
      }

      return $.run(
        Router.patchSearch(StudioRoute, route, {
          image,
        }).pipe(Command.asNoop),
      );
    },
  },
  view: (h, model) => {
    return StudioToasts(h, {
      view: (stack) => {
        return h.div(
          SkipLink(h),
          StudioPage(h, model),
          stack,
          ...StudioDock(h, {
            props: {
              active: dockPageOf(model.route),
            },
          }),
        );
      },
    });
  },
});

/**
 * The routes the browser Router takes over: only those an Effect UI page renders, so a link to any other page loads
 * the Remix page from the server.
 */
export const STUDIO_CLIENT_ROUTES = StudioRoute.subset(['Connection', 'ConnectionAnswer', 'Groups', 'Home', 'Library']);
