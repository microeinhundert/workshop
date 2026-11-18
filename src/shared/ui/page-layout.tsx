import { type Handle, type RemixNode, unsafeHTML } from 'remix/component';

import { studioRoutes } from '@/shared/ui/routes';

type ActivePage = 'connection' | 'library';

interface StudioDocumentProps {
  active: ActivePage;
  assetHref: string;
  children?: RemixNode;
  nonce: string;
  styles: string;
  title: string;
}

/** The skip link and sidebar shared by every Studio page. */
export const StudioNavigation = (handle: Handle<{ active: ActivePage }>) => {
  return () => {
    return (
      <>
        <a class="skip-link" href="#main">
          Skip to content
        </a>
        <aside class="sidebar" aria-label="Studio navigation">
          <a class="brand" href={studioRoutes.generations.href()} aria-label="FLUX Person Compose Studio home">
            <span class="brand-word">
              FLUX
              <span class="brand-dot" aria-hidden="true">
                ↗
              </span>
            </span>
            <span class="brand-caption">Person Compose Studio</span>
          </a>
          <nav aria-label="Studio">
            <a class="nav-link" href={studioRoutes.generations.href()} aria-current={handle.props.active === 'library' ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <rect x="3.5" y="3.5" width="6" height="6" rx="1.5" />
                <rect x="14.5" y="3.5" width="6" height="6" rx="1.5" />
                <rect x="3.5" y="14.5" width="6" height="6" rx="1.5" />
                <rect x="14.5" y="14.5" width="6" height="6" rx="1.5" />
              </svg>
              Generations
            </a>
            <a class="nav-link" href={studioRoutes.connection.href()} aria-current={handle.props.active === 'connection' ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <path d="M3 7h7m4 0h7M3 17h11m4 0h3" />
                <circle cx="12" cy="7" r="2.5" />
                <circle cx="16" cy="17" r="2.5" />
              </svg>
              Connection
            </a>
          </nav>
          <div class="sidebar-footer">
            <span class="privacy-dot" aria-hidden="true" />
            Private workspace
          </div>
        </aside>
      </>
    );
  };
};

/** The HTML document around a server-rendered Studio page. */
export const StudioDocument = (handle: Handle<StudioDocumentProps>) => {
  return () => {
    return (
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
          <title>{handle.props.title} · FLUX Person Compose Studio</title>
          <style nonce={handle.props.nonce} innerHTML={unsafeHTML(handle.props.styles)} />
        </head>
        <body>
          <StudioNavigation active={handle.props.active} />
          {handle.props.children}
          <script nonce={handle.props.nonce} type="module" src={handle.props.assetHref} />
        </body>
      </html>
    );
  };
};

/** The footer linking back to the collection. */
export const PageFooter = () => {
  return () => {
    return (
      <footer class="page-footer">
        <span>FLUX Person Compose Studio</span>
        <a href={studioRoutes.generations.href()}>Back to your collection ↑</a>
      </footer>
    );
  };
};
