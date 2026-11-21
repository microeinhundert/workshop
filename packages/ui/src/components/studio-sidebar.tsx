import { studioRoutes } from '@studio/shared/routes/studio-routes.ts';
import type { Handle } from 'remix/component';

import { ConnectionIcon } from '#src/components/connection-icon.tsx';
import { GenerationsIcon } from '#src/components/generations-icon.tsx';
import { NavigationLink } from '#src/components/navigation-link.tsx';
import { PrivacyDot } from '#src/components/privacy-dot.tsx';
import { StudioBrand } from '#src/components/studio-brand.tsx';

import styles from '#src/components/studio-sidebar.module.css';

/**
 * Sidebar entry highlighted as the current page.
 */
export type ActivePage = 'connection' | 'library';

/**
 * The sidebar every Studio page shares: the wordmark, the page links with the `active` one marked as current, and
 * the privacy note.
 */
export const StudioSidebar = (handle: Handle<{ readonly active: ActivePage }>) => {
  return () => {
    return (
      <aside aria-label="Studio navigation" class={styles.sidebar}>
        <StudioBrand />
        <nav aria-label="Studio" class={styles.navigation}>
          <NavigationLink current={handle.props.active === 'library'} href={studioRoutes.pages.generations.href()}>
            <GenerationsIcon />
            Generations
          </NavigationLink>
          <NavigationLink current={handle.props.active === 'connection'} href={studioRoutes.pages.connection.href()}>
            <ConnectionIcon />
            Connection
          </NavigationLink>
        </nav>
        <div class={styles.footer}>
          <PrivacyDot />
          Private workspace
        </div>
      </aside>
    );
  };
};
