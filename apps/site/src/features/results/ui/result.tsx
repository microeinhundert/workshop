import type { GenerationRef } from '@studio/shared/model/identifiers.ts';
import { studioClientEntry } from '@studio/ui/binding/client-entry.ts';
import { useQuery } from '@studio/ui/binding/component-atoms.ts';
import { PAGE_TOPLINE, PageFrame } from '@studio/ui/components/page-frame.tsx';
import { Struct } from 'effect';
import type { Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { ResultContent } from '#src/features/results/ui/result-content.tsx';
import { resultInfoQuery } from '#src/shared/rpc/studio-queries.ts';

/**
 * Props of {@link ResultPage}: the generation it shows and the query results the server loaded for it.
 */
interface ResultProps {
  readonly address: GenerationRef;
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
