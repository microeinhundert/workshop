import type { Handle, RemixNode } from 'remix/component';

import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { ConnectionIcon } from '#src/shared/ui/connection-icon.tsx';
import { GenerationsIcon } from '#src/shared/ui/generations-icon.tsx';
import { GroupsIcon } from '#src/shared/ui/groups-icon.tsx';

import styles from '#src/shared/ui/studio-dock/studio-dock.module.css';

/**
 * Dock entry highlighted as the current page.
 */
export type ActivePage = 'connection' | 'groups' | 'library';

/**
 * Props of {@link StudioDock}: the page whose entry is marked as current.
 */
interface StudioDockProps {
  readonly active: ActivePage;
}

/**
 * Props of {@link StudioDockTab}: the tab's label and icon, where it leads and whether it is the current page.
 */
interface StudioDockTabProps {
  readonly children: RemixNode;
  readonly current: boolean;
  readonly href: string;
}

/**
 * One tab of the dock; the current one sits on the lit lens.
 */
export const StudioDockTab = (handle: Handle<StudioDockTabProps>) => {
  return () => {
    const { props } = handle;

    return (
      <a aria-current={props.current ? 'page' : undefined} class={styles.tab} data-rmx-prefetch="intent" href={props.href}>
        {props.children}
      </a>
    );
  };
};

/**
 * The navigation every Studio page shares, floating above the images at the bottom of the screen: the Library and
 * Groups tabs on one glass bar and the connection settings on a round glass button beside them, over a soft blurred
 * scrim that keeps them legible.
 */
export const StudioDock = (handle: Handle<StudioDockProps>) => {
  return () => {
    const { active } = handle.props;
    const isConnection = active === 'connection';

    return [
      <div aria-hidden="true" class={styles.scrim} />,
      <nav aria-label="Studio" class={styles.dock}>
        <div class={styles.tabs}>
          <StudioDockTab current={active === 'library'} href={studioRoutes.pages.home.href()}>
            <GenerationsIcon />
            Library
          </StudioDockTab>
          <StudioDockTab current={active === 'groups'} href={studioRoutes.pages.groups.href()}>
            <GroupsIcon />
            Groups
          </StudioDockTab>
        </div>
        <a aria-current={isConnection ? 'page' : undefined} aria-label="Connection" class={styles.connection} data-rmx-prefetch="intent" href={studioRoutes.pages.connection.href()}>
          <ConnectionIcon />
        </a>
      </nav>,
    ];
  };
};
