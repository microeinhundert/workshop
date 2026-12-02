import { String } from 'effect';
import { useStaticSearch } from 'fumadocs-core/search/client';
import { SearchDialog as FumadocsSearchDialog, SearchDialogClose, SearchDialogContent, SearchDialogHeader, SearchDialogIcon, SearchDialogInput, SearchDialogList, SearchDialogOverlay, type SharedProps } from 'fumadocs-ui/components/dialog/search';
import type { ReactElement } from 'react';

import { SEARCH_INDEX_PATH } from '#src/shared/model/site-paths.ts';

/**
 * The search dialog: it downloads the index the build exported, once, and searches it in the browser, so search works
 * on a static host with no server behind it.
 */
export const SearchDialog = (props: SharedProps): ReactElement => {
  const search = useStaticSearch({
    from: String.concat(import.meta.env.BASE_URL, SEARCH_INDEX_PATH),
  });

  return (
    <FumadocsSearchDialog {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
      </SearchDialogContent>
    </FumadocsSearchDialog>
  );
};
