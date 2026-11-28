import type { Html } from '@effect/ui/html';
import { ConnectionIcon } from '@studio/icons/views/connection.ts';
import { GroupsIcon } from '@studio/icons/views/groups.ts';
import { LibraryIcon } from '@studio/icons/views/library.ts';
import { ProgressiveBlur } from '@studio/ui/primitives/progressive-blur/progressive-blur.ts';
import { Function } from 'effect';

import { StudioRoute } from '#src/app/ui/studio-route.ts';

import styles from '#src/app/ui/studio-dock/studio-dock.module.css';

/**
 * The dock entry marked as the current page.
 */
export type DockPage = 'connection' | 'groups' | 'library';

/**
 * The dock entry a route marks as current: the groups for a group and the groups listing, the connection for its page
 * and the library for every other page.
 */
export const dockPageOf = (route: typeof StudioRoute.Type) => {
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
 * Props of {@link StudioDock}: the page whose entry is marked as current.
 */
export interface StudioDockProps {
  readonly active: DockPage;
}

/**
 * One tab of the dock, leading to `href`; the current one sits on the lit lens.
 */
const StudioDockTab = <Msg>(h: Html.H<Msg>, href: string, current: boolean) => {
  return h.a
    .attr('aria-current', current ? 'page' : undefined)
    .class(styles.tab)
    .attr('href', href);
};

/**
 * The navigation every Studio page shares, floating above the images at the bottom of the screen: the Library and
 * Groups tabs on one glass bar and the connection settings on a round glass button beside them, over a soft blurred
 * scrim that keeps them legible. The links print from the route table, so the browser Router follows those of the
 * Effect UI pages.
 */
export const StudioDock = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly props: StudioDockProps;
  },
) => {
  const { active } = options.props;
  const isConnection = active === 'connection';

  return [
    ProgressiveBlur(h, {
      props: {
        edge: 'bottom',
      },
    }).class(styles.scrim),
    h.nav
      .attr('aria-label', 'Studio')
      .class(styles.dock)
      .children(
        h.div
          .class(styles.tabs)
          .children(StudioDockTab(h, StudioRoute.print(StudioRoute.Library()), active === 'library').children(LibraryIcon(h), 'Library'), StudioDockTab(h, StudioRoute.print(StudioRoute.Groups()), active === 'groups').children(GroupsIcon(h), 'Groups')),
        h.a
          .attr('aria-current', isConnection ? 'page' : undefined)
          .attr('aria-label', 'Connection')
          .class(styles.connection)
          .attr('href', StudioRoute.print(StudioRoute.Connection()))
          .children(ConnectionIcon(h)),
      ),
  ];
};
