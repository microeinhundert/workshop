import { ButtonLink } from '@/shared/ui/button';
import { PageHeading } from '@/shared/ui/page-heading';

/**
 * Where ChatGPT users install the Studio plugin, which creates new generations.
 */
const PLUGIN_URL = 'https://chatgpt.com/plugins/plugin_asdk_app_sites_b692168177b881918f6176d47a06e9e5';

/**
 * The gallery's heading with the link back to ChatGPT, where new generations are created.
 */
export const GalleryHeader = () => {
  return () => {
    return (
      <PageHeading eyebrow="THE COLLECTION" intro="Compositions, versions, and the ideas behind them." title="Your generations">
        <ButtonLink href={PLUGIN_URL} rel="noopener" target="_blank" variant="primary">
          Open in ChatGPT <span aria-hidden="true">↗</span>
        </ButtonLink>
      </PageHeading>
    );
  };
};
