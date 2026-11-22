import { NavigationLink } from '@studio/ui/components/navigation-link/navigation-link.tsx';
import { PrivacyDot } from '@studio/ui/components/privacy-dot/privacy-dot.tsx';
import type { Handle } from 'remix/component';

import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { ConnectionIcon } from '#src/shared/ui/connection-icon.tsx';
import { GenerationsIcon } from '#src/shared/ui/generations-icon.tsx';
import { StarIcon } from '#src/shared/ui/star-icon.tsx';
import { StudioBrand } from '#src/shared/ui/studio-brand/studio-brand.tsx';

import styles from '#src/shared/ui/studio-sidebar/studio-sidebar.module.css';

/**
 * Sidebar entry highlighted as the current page.
 */
export type ActivePage = 'connection' | 'favorites' | 'library';

/**
 * The gallery filtered to the favorites.
 */
const FAVORITES_HREF = studioRoutes.pages.generations.href(null, {
  searchParams: {
    filter: 'favorites',
  },
});

/**
 * Props of {@link StudioSidebar} and {@link StudioSidebarNavigation}: the page whose entry is marked as current.
 */
interface StudioSidebarProps {
  readonly active: ActivePage;
}

/**
 * The page links of the sidebar, the `active` one marked as current.
 */
export const StudioSidebarNavigation = (handle: Handle<StudioSidebarProps>) => {
  return () => {
    return (
      <nav aria-label="Studio" class={styles.navigation}>
        <NavigationLink current={handle.props.active === 'library'} href={studioRoutes.pages.generations.href()}>
          <GenerationsIcon />
          Generations
        </NavigationLink>
        <NavigationLink current={handle.props.active === 'favorites'} href={FAVORITES_HREF}>
          <StarIcon />
          Favorites
        </NavigationLink>
        <NavigationLink current={handle.props.active === 'connection'} href={studioRoutes.pages.connection.href()}>
          <ConnectionIcon />
          Connection
        </NavigationLink>
      </nav>
    );
  };
};

/**
 * The sidebar every Studio page shares: the wordmark, the page links with the `active` one marked as current, and
 * the privacy note.
 */
export const StudioSidebar = (handle: Handle<StudioSidebarProps>) => {
  return () => {
    return (
      <aside aria-label="Studio navigation" class={styles.sidebar}>
        <StudioBrand />
        <StudioSidebarNavigation active={handle.props.active} />
        <div class={styles.footer}>
          <PrivacyDot />
          Private workspace
        </div>
      </aside>
    );
  };
};
