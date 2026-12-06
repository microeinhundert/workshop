import type { Html } from '@effect/ui/html';
import { ConnectionIcon } from '@microeinhundert/studio-icons/shared/ui/connection.ts';
import { GroupsIcon } from '@microeinhundert/studio-icons/shared/ui/groups.ts';
import { LibraryIcon } from '@microeinhundert/studio-icons/shared/ui/library.ts';
import { SnapshotsIcon } from '@microeinhundert/studio-icons/shared/ui/snapshots.ts';
import { ProgressiveBlur } from '@microeinhundert/studio-ui/shared/ui/progressive-blur/progressive-blur.ts';
import { Function } from 'effect';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

import styles from '#src/app/ui/studio-dock/studio-dock.module.css';

/**
 * The dock entry marked as the current page.
 */
export type DockPage = 'connection' | 'groups' | 'library' | 'snapshots';

/**
 * The dock entry a route marks as current: the groups for a group and the groups listing, the connection for its page,
 * the snapshots for the Snapshot Finder and its favorites and the library for every other page.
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
    SnapshotCollection: Function.constant<DockPage>('snapshots'),
    SnapshotCollections: Function.constant<DockPage>('snapshots'),
    SnapshotFavorites: Function.constant<DockPage>('snapshots'),
    Snapshots: Function.constant<DockPage>('snapshots'),
  });
};

/**
 * Props of {@link StudioDock}: the page whose entry is marked as current.
 */
export interface StudioDockProps {
  readonly active: DockPage;
}

/**
 * Props of {@link StudioDockTab}: where it leads and whether it is the current page's.
 */
interface StudioDockTabProps {
  readonly current: boolean;
  readonly href: string;
}

/**
 * Options of {@link StudioDockTab}.
 */
interface StudioDockTabOptions {
  /**
   * The props of the tab.
   */
  readonly props: StudioDockTabProps;
}

/**
 * One tab of the dock, leading to `href`; the current one sits on the lit lens.
 */
const StudioDockTab = <Msg>(h: Html.H<Msg>, options: StudioDockTabOptions) => {
  const { current, href } = options.props;

  return h.a
    .attr('aria-current', current ? 'page' : undefined)
    .class(styles.tab)
    .attr('href', href);
};

/**
 * Options of {@link StudioDock}.
 */
export interface StudioDockOptions {
  /**
   * The props of the dock.
   */
  readonly props: StudioDockProps;
}

/**
 * The Library, Groups and Snapshots tabs on their glass bar, the current page's on the lit lens.
 */
const StudioDockTabs = <Msg>(h: Html.H<Msg>, options: StudioDockOptions) => {
  const { active } = options.props;

  return h.div.class(styles.tabs).children(
    StudioDockTab(h, {
      props: {
        current: active === 'library',
        href: StudioRoute.print(StudioRoute.Library()),
      },
    }).children(LibraryIcon(h), 'Library'),
    StudioDockTab(h, {
      props: {
        current: active === 'groups',
        href: StudioRoute.print(StudioRoute.Groups()),
      },
    }).children(GroupsIcon(h), 'Groups'),
    StudioDockTab(h, {
      props: {
        current: active === 'snapshots',
        href: StudioRoute.print(StudioRoute.Snapshots()),
      },
    }).children(SnapshotsIcon(h), 'Snapshots'),
  );
};

/**
 * The navigation every Studio page shares, floating above the images at the bottom of the screen: the Library, Groups
 * and Snapshots tabs on one glass bar and the connection settings on a round glass button beside them, over a soft blurred
 * scrim that keeps them legible. The links print from the route table, so the browser Router follows those of the
 * Effect UI pages.
 */
export const StudioDock = <Msg>(h: Html.H<Msg>, options: StudioDockOptions) => {
  const isConnection = options.props.active === 'connection';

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
        StudioDockTabs(h, options),
        h.a
          .attr('aria-current', isConnection ? 'page' : undefined)
          .attr('aria-label', 'Connection')
          .class(styles.connection)
          .attr('href', StudioRoute.print(StudioRoute.Connection()))
          .children(ConnectionIcon(h)),
      ),
  ];
};
