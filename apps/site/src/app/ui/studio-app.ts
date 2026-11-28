import { Command, Component, Head, Router, UiSchema } from '@effect/ui';
import { Html, HtmlHead } from '@effect/ui/html';
import { SkipLink } from '@studio/ui/primitives/skip-link/skip-link.ts';
import { StudioToasts } from '@studio/ui/primitives/toasts/toasts.ts';
import { Function, Option, Predicate, Schema } from 'effect';

import { type DockPage, StudioDock } from '#src/app/ui/studio-dock/studio-dock.ts';
import { groupPageProps, type GroupRoute, groupsPageProps, libraryPageProps, type LibraryRoute, resultPageProps, type ResultRoute } from '#src/app/ui/studio-page-props.ts';
import { STUDIO_PAGE_QUERIES, studioPrefetch } from '#src/app/ui/studio-prefetch.ts';
import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { ConnectionPage } from '#src/features/connections/ui/connection/connection.ts';
import { GroupsPage } from '#src/features/generations/ui/groups-page/groups-page.ts';
import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { GroupPage } from '#src/features/results/ui/group-page/group-page.ts';
import { LibraryPage } from '#src/features/results/ui/library-page/library-page.ts';
import { ResultPage } from '#src/features/results/ui/result-page/result-page.ts';
import { LookupFailureSchema } from '#src/shared/model/lookup-failure.ts';

/**
 * What the Studio root is told: the route the Router moved to, the request of the library page and of the group page
 * that its address name the image its viewer shows, or none, the group page's request to leave for the groups, the
 * result page's request to leave for the library, and the report of the group page and of the result page that its
 * record could not be loaded.
 */
export const StudioAppMessage = UiSchema.TaggedEnum({
  ChangedRoute: {
    route: StudioRoute,
  },
  FailedLookupGroupPage: {
    failure: LookupFailureSchema,
  },
  FailedLookupResultPage: {
    failure: LookupFailureSchema,
  },
  RequestedGroupsGroupPage: {},
  RequestedImageGroupPage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
  RequestedImageLibraryPage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
  RequestedLibraryResultPage: {},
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
 * What the Studio root holds: the route, first from its props and then from every navigation, the server's rejection
 * of a posted key until the first navigation, and the failure of a group or result page whose record could not be loaded, until
 * the next navigation, which the server answers with the failure's status.
 */
export const StudioAppModel = Schema.Struct({
  ...StudioAppProps.fields,
  failedLookup: Schema.Option(LookupFailureSchema),
});

/**
 * The page of a route no Effect UI page renders yet: the server answers those URLs with the Remix pages, and the
 * browser Router leaves their links to a full page load (`STUDIO_CLIENT_ROUTES` of `app/ui/studio-client-routes.ts`), so this only marks the gap.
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
 * A route whose page holds a viewer: the library routes and a group, each naming the image it shows in its search.
 */
type ViewerRoute = Extract<
  typeof StudioRoute.Type,
  {
    readonly _tag: 'Group' | 'Home' | 'Library';
  }
>;

/**
 * Whether a route is a viewer route.
 */
const isViewerRoute = (route: typeof StudioRoute.Type): route is ViewerRoute => {
  return Predicate.isTagged(route, 'Group') || Predicate.isTagged(route, 'Home') || Predicate.isTagged(route, 'Library');
};

/**
 * What an `update` of the Studio root is given; it must follow the component's queries and reads if those are added.
 */
type StudioAppUpdate = Component.Update<typeof StudioAppModel.Type, typeof StudioAppMessage.Type, never, typeof StudioAppProps.Type>;

/**
 * The messages of the Studio root with the given tags, so a handler shared by several of them is typed by the schema.
 */
type StudioAppMessageOf<Tag extends (typeof StudioAppMessage.Type)['_tag']> = Extract<
  typeof StudioAppMessage.Type,
  {
    readonly _tag: Tag;
  }
>;

/**
 * The root's answer to a page's request that its address name the given image, or none: it patches the search of a
 * viewer route and leaves any other route alone.
 */
const requestedImage = ($: StudioAppUpdate, { image }: StudioAppMessageOf<'RequestedImageGroupPage' | 'RequestedImageLibraryPage'>) => {
  const { route } = $.model;

  if (!isViewerRoute(route)) {
    return $.model;
  }

  return $.run(
    Router.patchSearch(StudioRoute, route, {
      image,
    }).pipe(Command.asNoop),
  );
};

/**
 * The root's answer to a page's report that the record its address names could not be loaded: it holds the failure
 * until the next navigation.
 */
const failedLookup = ($: StudioAppUpdate, { failure }: StudioAppMessageOf<'FailedLookupGroupPage' | 'FailedLookupResultPage'>) => {
  return $.evolve({
    failedLookup: Option.some(failure),
  });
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
          return StudioAppMessage.RequestedImageLibraryPage({
            image,
          });
        },
      },
      props: libraryPageProps(library),
    });
  };
};

/**
 * The view of the group page of a group route, keyed by its path, so a change of open image updates it in place; its
 * requests for the image its address names and to leave for the groups come up as {@link StudioAppMessage}s.
 */
const groupPageIn = (h: Html.H<typeof StudioAppMessage.Type>) => {
  return (group: GroupRoute) => {
    return GroupPage(h, {
      key: StudioRoute.printPath(group),
      onEmit: {
        FailedLookup: ({ failure }) => {
          return StudioAppMessage.FailedLookupGroupPage({
            failure,
          });
        },
        RequestedGroups: () => {
          return StudioAppMessage.RequestedGroupsGroupPage();
        },
        RequestedImage: ({ image }) => {
          return StudioAppMessage.RequestedImageGroupPage({
            image,
          });
        },
      },
      props: groupPageProps(group),
    });
  };
};

/**
 * The view of the result page of a result route, keyed by its path; its request to leave for the library and its
 * report that its result could not be loaded come up as {@link StudioAppMessage}s.
 */
const resultPageIn = (h: Html.H<typeof StudioAppMessage.Type>) => {
  return (result: ResultRoute) => {
    return ResultPage(h, {
      key: StudioRoute.printPath(result),
      onEmit: {
        FailedLookup: ({ failure }) => {
          return StudioAppMessage.FailedLookupResultPage({
            failure,
          });
        },
        RequestedLibrary: () => {
          return StudioAppMessage.RequestedLibraryResultPage();
        },
      },
      props: resultPageProps(result),
    });
  };
};

/**
 * The page of a route: the library, group, result, groups and connection pages keyed by their path, so a new path mounts a fresh
 * page while a search change updates it in place, the connection page with the server's rejection at the key form's action, and
 * the unported page for every route Effect UI does not render yet.
 */
const StudioPage = (h: Html.H<typeof StudioAppMessage.Type>, { rejection, route }: typeof StudioAppProps.Type) => {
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
    Group: groupPageIn(h),
    Groups: (groups) => {
      return GroupsPage(h, {
        key: StudioRoute.printPath(groups),
        props: groupsPageProps(groups),
      });
    },
    Home: libraryPageIn(h),
    Library: libraryPageIn(h),
    NotFound: unported,
    Result: resultPageIn(h),
  });
};

/**
 * The root of the Effect UI Studio: it holds the route, titles every page "{title} · FLUX Person Compose Studio" in
 * English and renders the route's page between the skip link and the dock that every Studio page shares, followed by
 * the stack of toasts that every update beneath it posts to with `$.send(ToastProvider, Toasts.show(…))`; it prefetches the
 * queries of the page a link or a push leads to (`studioPrefetch`). Without the query layers that prefetch needs.
 */
export const StudioAppNoDeps = Html.component({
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
    return {
      ...$.props,
      failedLookup: Option.none(),
    };
  },
  subscriptions: ({ model }) => {
    return [
      Router.subscription(StudioRoute, model.route, (route) => {
        return StudioAppMessage.ChangedRoute({
          route,
        });
      }),
      studioPrefetch,
    ];
  },
  update: {
    ChangedRoute: (_$, { route }) => {
      return {
        failedLookup: Option.none(),
        route,
      };
    },
    FailedLookupGroupPage: failedLookup,
    FailedLookupResultPage: failedLookup,
    RequestedGroupsGroupPage: ($) => {
      return $.run(Router.push(StudioRoute, StudioRoute.Groups()).pipe(Command.asNoop));
    },
    RequestedImageGroupPage: requestedImage,
    RequestedImageLibraryPage: requestedImage,
    RequestedLibraryResultPage: ($) => {
      return $.run(Router.push(StudioRoute, StudioRoute.Library()).pipe(Command.asNoop));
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
 * The root of the Effect UI Studio with the query layers of the pages it prefetches (`STUDIO_PAGE_QUERIES`).
 */
export const StudioApp = StudioAppNoDeps.pipe(Component.provide(STUDIO_PAGE_QUERIES));
