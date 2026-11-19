import { Option } from 'effect';
import { AsyncResult, type Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { ResultContent } from '@/features/results/ui/result-content';
import { resultInfoQuery } from '@/shared/rpc/studio-client';
import type { GenerationAddressSchema } from '@/shared/rpc/studio-rpcs';
import { studioClientEntry } from '@/shared/ui/client-entry';
import { useQuery } from '@/shared/ui/component-atoms';
import { Workspace } from '@/shared/ui/workspace';

/**
 * Props of the result page: the generation it shows and the query results the server loaded for it.
 */
interface ResultProps {
  readonly address: typeof GenerationAddressSchema.Type;
  readonly hydration: readonly Hydration.DehydratedAtom[];
}

/**
 * The query of the generation the props name.
 */
const infoQuery = (props: ResultProps) => {
  return resultInfoQuery(props.address);
};

/**
 * The query results the server loaded for the page.
 */
const seededResults = (props: ResultProps) => {
  return props.hydration;
};

/**
 * The detail page of one finished generation: preview, download, prompt and saving help.
 */
const ResultPage = (handle: Handle<ResultProps>) => {
  const info = useQuery(handle, infoQuery, seededResults);

  return () => {
    return (
      <Workspace>
        {Option.match(AsyncResult.value(info()), {
          onNone: () => {
            return null;
          },
          onSome: (loaded) => {
            return <ResultContent info={loaded} />;
          },
        })}
      </Workspace>
    );
  };
};

/**
 * The result page, hydrated in the browser from the Studio client bundle.
 */
export const Result = clientEntry(studioClientEntry('Result'), ResultPage);
