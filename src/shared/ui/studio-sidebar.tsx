import type { Handle } from 'remix/component';

import { studioRoutes } from '@/shared/routes/studio-routes';
import { ConnectionIcon } from '@/shared/ui/connection-icon';
import { GenerationsIcon } from '@/shared/ui/generations-icon';
import { NavigationLink } from '@/shared/ui/navigation-link';
import { PrivacyDot } from '@/shared/ui/privacy-dot';
import { StudioBrand } from '@/shared/ui/studio-brand';

import styles from '@/shared/ui/studio-sidebar.module.css';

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
