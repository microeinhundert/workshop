import { type Handle, type RemixNode, unsafeHTML } from 'remix/component';

import { studioRoutes } from '@/shared/ui/routes';

/**
 * Sidebar entry highlighted as the current page.
 */
type ActivePage = 'connection' | 'library';

/**
 * Props of {@link StudioDocument}.
 */
interface StudioDocumentProps {
  readonly active: ActivePage;
  readonly assetHref: string;
  readonly children?: RemixNode;
  readonly nonce: string;
  readonly styles: string;
  readonly title: string;
}

/**
 * The FLUX wordmark linking to the generations library.
 */
const StudioBrand = () => {
  return () => {
    return (
      <a aria-label="FLUX Person Compose Studio home" class="brand" data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
        <span class="brand-word">
          FLUX
          <span aria-hidden="true" class="brand-dot">
            ↗
          </span>
        </span>
        <span class="brand-caption">Person Compose Studio</span>
      </a>
    );
  };
};

/**
 * Four-tile grid icon of the generations library link.
 */
const GenerationsIcon = () => {
  return () => {
    return (
      <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
        <rect height="6" rx="1.5" width="6" x="3.5" y="3.5" />
        <rect height="6" rx="1.5" width="6" x="14.5" y="3.5" />
        <rect height="6" rx="1.5" width="6" x="3.5" y="14.5" />
        <rect height="6" rx="1.5" width="6" x="14.5" y="14.5" />
      </svg>
    );
  };
};

/**
 * Slider icon of the connection settings link.
 */
const ConnectionIcon = () => {
  return () => {
    return (
      <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
        <path d="M3 7h7m4 0h7M3 17h11m4 0h3" />
        <circle cx="12" cy="7" r="2.5" />
        <circle cx="16" cy="17" r="2.5" />
      </svg>
    );
  };
};

/**
 * The skip link and sidebar shared by every Studio page.
 * The link of the `active` page is marked with `aria-current="page"`.
 */
export const StudioNavigation = (handle: Handle<{ readonly active: ActivePage }>) => {
  return () => {
    return (
      <>
        <a class="skip-link" href="#main">
          Skip to content
        </a>
        <aside aria-label="Studio navigation" class="sidebar">
          <StudioBrand />
          <nav aria-label="Studio">
            <a aria-current={handle.props.active === 'library' ? 'page' : undefined} class="nav-link" data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
              <GenerationsIcon />
              Generations
            </a>
            <a aria-current={handle.props.active === 'connection' ? 'page' : undefined} class="nav-link" data-rmx-prefetch="intent" href={studioRoutes.pages.connection.href()}>
              <ConnectionIcon />
              Connection
            </a>
          </nav>
          <div class="sidebar-footer">
            <span aria-hidden="true" class="privacy-dot" />
            Private workspace
          </div>
        </aside>
      </>
    );
  };
};

/**
 * The HTML document around a server-rendered Studio page.
 * Inline styles and the module script carry the request's CSP nonce.
 */
export const StudioDocument = (handle: Handle<StudioDocumentProps>) => {
  return () => {
    return (
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta content="width=device-width,initial-scale=1,viewport-fit=cover" name="viewport" />
          <title>{handle.props.title} · FLUX Person Compose Studio</title>
          <style innerHTML={unsafeHTML(handle.props.styles)} nonce={handle.props.nonce} />
        </head>
        <body>
          <StudioNavigation active={handle.props.active} />
          {handle.props.children}
          <script nonce={handle.props.nonce} src={handle.props.assetHref} type="module" />
        </body>
      </html>
    );
  };
};

/**
 * The footer linking back to the generations collection.
 */
export const PageFooter = () => {
  return () => {
    return (
      <footer class="page-footer">
        <span>FLUX Person Compose Studio</span>
        <a data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
          Back to your collection ↑
        </a>
      </footer>
    );
  };
};
