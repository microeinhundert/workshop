import { String } from 'effect';
import { useStaticSearch } from 'fumadocs-core/search/client';
import { SearchDialog, SearchDialogClose, SearchDialogContent, SearchDialogHeader, SearchDialogIcon, SearchDialogInput, SearchDialogList, SearchDialogOverlay, type SharedProps, useSearch } from 'fumadocs-ui/components/dialog/search';
import type { ReactElement } from 'react';

import { SEARCH_INDEX_PATH } from '#src/shared/model/site-paths.ts';

/**
 * What the dialog says of a search without a result: what it looked for, and what to try.
 */
const NothingFound = (): ReactElement => {
  // What the list answers: the field may already hold more, which the next search looks for.
  const { query } = useSearch();

  return (
    <div className="flex flex-col gap-1 px-6 py-12 text-center text-sm text-balance" role="status">
      <p className="wrap-anywhere text-fd-foreground">Nothing matches “{query}”.</p>
      <p className="text-fd-muted-foreground">Try a single word, or the first letters of a name.</p>
    </div>
  );
};

/**
 * The search dialog: it downloads the index the build exported, once, and searches
 * it in the browser, so search works on a static host with no server behind it.
 */
export const StaticSearchDialog = (props: SharedProps): ReactElement => {
  const search = useStaticSearch({
    from: String.concat(import.meta.env.BASE_URL, SEARCH_INDEX_PATH),
  });

  return (
    <SearchDialog {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList
          // The box grows to the height of its results. With fumadocs' `overflow-hidden` it can be scrolled
          // while it does, and springs back at its full height, which moves a result away under a press.
          className="overflow-clip"
          Empty={() => {
            return <NothingFound />;
          }}
        />
      </SearchDialogContent>
    </SearchDialog>
  );
};
