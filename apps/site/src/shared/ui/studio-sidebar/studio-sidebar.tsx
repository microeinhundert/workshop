import { NavigationLink } from '@studio/ui/components/navigation-link/navigation-link.tsx';
import { PrivacyDot } from '@studio/ui/components/privacy-dot/privacy-dot.tsx';
import type { Handle } from 'remix/component';

import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { ConnectionIcon } from '#src/shared/ui/connection-icon.tsx';
import { GenerationsIcon } from '#src/shared/ui/generations-icon.tsx';
import { StudioBrand } from '#src/shared/ui/studio-brand/studio-brand.tsx';

import styles from '#src/shared/ui/studio-sidebar/studio-sidebar.module.css';

/**
 * Sidebar entry highlighted as the current page.
 */
export type ActivePage = 'connection' | 'library';

/**
 * The sidebar every Studio page shares: the wordmark, the page links with the `active` one marked as current, and
 * the privacy note.
 */
export const StudioSidebar = (
  handle: Handle<{
    readonly active: ActivePage;
  }>,
) => {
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
