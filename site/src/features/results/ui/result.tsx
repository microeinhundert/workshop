import { Struct } from 'effect';
import type { Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { ResultContent } from '@/features/results/ui/result-content';
import type { GenerationAddressSchema } from '@/shared/model/identity';
import { resultInfoQuery } from '@/shared/rpc/studio-queries';
import { studioClientEntry } from '@/shared/ui/client-entry';
import { useQuery } from '@/shared/ui/component-atoms';
import { PAGE_TOPLINE, PageFrame } from '@/shared/ui/page-frame';

/**
 * Props of {@link ResultPage}: the generation it shows and the query results the server loaded for it.
 */
interface ResultProps {
  readonly address: typeof GenerationAddressSchema.Type;
  readonly hydration: readonly Hydration.DehydratedAtom[];
}

/**
 * The query of the generation the props name.
 */
const infoQuery = (props: ResultProps) => {
  return resultInfoQuery.atom(props.address);
};

/**
 * The detail page of one finished generation: preview, download, prompt and saving help.
 */
const ResultPage = (handle: Handle<ResultProps>) => {
  const info = useQuery(handle, infoQuery, Struct.get('hydration'));

  return () => {
    return (
      <PageFrame
        content={(loaded) => {
          return <ResultContent info={loaded} />;
        }}
        result={info()}
        topline={PAGE_TOPLINE.Back({ privacy: 'Private composition' })}
        width="detail"
      />
    );
  };
};

/**
 * The result page, hydrated in the browser from the Studio client bundle.
 */
export const Result = clientEntry(studioClientEntry('Result'), ResultPage);
