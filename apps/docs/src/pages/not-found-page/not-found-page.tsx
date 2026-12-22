import { useSearchContext } from 'fumadocs-ui/contexts/search';
import type { ReactElement } from 'react';
import { Link, type MetaDescriptor } from 'react-router';

import { NOT_FOUND_TITLE } from '#src/shared/model/page-meta.ts';
import { DOCS_ROUTE } from '#src/shared/model/site-paths.ts';
import { MAIN_ACTION, MessagePage, OTHER_ACTION } from '#src/shared/ui/message-page.tsx';

/**
 * The title of the page for a path the site has no page at.
 */
export const meta = (): readonly MetaDescriptor[] => {
  return [
    {
      title: NOT_FOUND_TITLE,
    },
  ];
};

/**
 * The page for a path the site has no page at, with the ways back into the docs: their start, and the search.
 */
const NotFoundPage = (): ReactElement => {
  const { setOpenSearch } = useSearchContext();

  return (
    <MessagePage text="The address is mistyped, or the page has moved." title="There is no page here">
      <Link className={MAIN_ACTION} to={DOCS_ROUTE}>
        Open the docs
      </Link>
      <button
        className={OTHER_ACTION}
        onClick={() => {
          setOpenSearch(true);
        }}
        type="button"
      >
        Search
      </button>
    </MessagePage>
  );
};

export default NotFoundPage;
