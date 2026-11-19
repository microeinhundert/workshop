import { PageTopline } from '@/shared/ui/page-topline';
import { PrivacyDot } from '@/shared/ui/privacy-dot';
import { PrivateLabel } from '@/shared/ui/private-label';

/**
 * The gallery's location in the Studio and its privacy note.
 */
export const GalleryTopline = () => {
  return () => {
    return (
      <PageTopline>
        <span>Studio / Library</span>
        <PrivateLabel>
          <PrivacyDot />
          Only visible to you
        </PrivateLabel>
      </PageTopline>
    );
  };
};
