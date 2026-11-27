import { useQuery } from '@studio/ui/lib/component-atoms.ts';
import { Effect, Function, Struct } from 'effect';
import type { Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { DeletionFlow } from '#src/features/generations/ui/deletion-flow.tsx';
import { infoImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerStage } from '#src/features/results/ui/viewer-stage/viewer-stage.remix.tsx';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { resultInfoQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { studioClientEntry } from '#src/shared/ui/client-entry.ts';
import { PageFrame } from '#src/shared/ui/page-frame/page-frame.tsx';
import { PageTopbarBack } from '#src/shared/ui/page-topbar/page-topbar.tsx';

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
 * The page of one finished generation: the image full screen in the viewer, with its favorite star, details and
 * deletion, and the way back to the library. Deleting it returns to the library.
 */
const ResultPage = (handle: Handle<ResultProps>) => {
  const info = useQuery(handle, infoQuery, Struct.get('hydration'));

  return () => {
    return (
      <DeletionFlow page="result">
        <PageFrame
          content={(loaded) => {
            return <ViewerStage close={<PageTopbarBack href={studioRoutes.pages.library.href()} />} images={[infoImage(loaded)]} onShow={Function.constant(Effect.void)} start={0} />;
          }}
          result={info()}
        />
      </DeletionFlow>
    );
  };
};

/**
 * The result page, hydrated in the browser from the Studio client bundle.
 */
export const Result = clientEntry(studioClientEntry('Result'), ResultPage);
