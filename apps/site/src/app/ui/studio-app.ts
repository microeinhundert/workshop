import { Head, Router, UiSchema } from '@effect/ui';
import { Html, HtmlHead } from '@effect/ui/html';
import { SkipLink } from '@studio/ui/primitives/skip-link/skip-link.ts';
import { StudioToasts } from '@studio/ui/primitives/toasts/toasts.ts';
import { Function, Schema } from 'effect';

import { type DockPage, StudioDock } from '#src/app/ui/studio-dock/studio-dock.ts';
import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { GroupsPage } from '#src/features/generations/ui/groups-page/groups-page.ts';

/**
 * What the Studio root is told: the route the Router moved to.
 */
const StudioAppMessage = UiSchema.TaggedEnum({
  ChangedRoute: {
    route: StudioRoute,
  },
});

/**
 * The route the Studio root holds, first from its props and then from every navigation.
 */
const RouteModel = Schema.Struct({
  route: StudioRoute,
});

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
    Group: Function.constant<DockPage>('groups'),
    Groups: Function.constant<DockPage>('groups'),
    Home: Function.constant<DockPage>('library'),
    Library: Function.constant<DockPage>('library'),
    NotFound: Function.constant<DockPage>('library'),
    Result: Function.constant<DockPage>('library'),
  });
};

/**
 * The page of a route: the groups page keyed by its path, so a new path mounts a fresh page while a search change
 * updates it in place, and the unported page for every route Effect UI does not render yet.
 */
const StudioPage = <Msg>(h: Html.H<Msg>, route: typeof StudioRoute.Type) => {
  return StudioRoute.match(route, {
    Connection: () => {
      return UnportedPage(h);
    },
    Group: () => {
      return UnportedPage(h);
    },
    Groups: (groups) => {
      return GroupsPage(h, {
        key: StudioRoute.printPath(groups),
        props: {
          start: groups.search,
        },
      });
    },
    Home: () => {
      return UnportedPage(h);
    },
    Library: () => {
      return UnportedPage(h);
    },
    NotFound: () => {
      return UnportedPage(h);
    },
    Result: () => {
      return UnportedPage(h);
    },
  });
};

/**
 * The root of the Effect UI Studio: it holds the route, titles every page "{title} · FLUX Person Compose Studio" in
 * English and renders the route's page between the skip link and the dock that every Studio page shares, followed by
 * the stack of toasts that every update beneath it posts to with `$.send(ToastProvider, Toasts.show(…))`.
 */
export const StudioApp = Html.component({
  message: StudioAppMessage,
  model: RouteModel,
  name: 'StudioApp',
  props: RouteModel,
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
    return {
      route: $.props.route,
    };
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
  update: (_$, message) => {
    return StudioAppMessage.match(message, {
      ChangedRoute: ({ route }) => {
        return {
          route,
        };
      },
    });
  },
  view: (h, { route }) => {
    return StudioToasts(h, {
      view: (stack) => {
        return h.div(
          SkipLink(h),
          StudioPage(h, route),
          stack,
          ...StudioDock(h, {
            props: {
              active: dockPageOf(route),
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
export const STUDIO_CLIENT_ROUTES = StudioRoute.subset(['Groups']);
