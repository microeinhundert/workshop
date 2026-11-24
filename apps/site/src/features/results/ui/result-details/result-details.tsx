import { ButtonLink } from '@studio/ui/components/button/button.tsx';
import { Spinner } from '@studio/ui/components/spinner/spinner.tsx';
import { useQuery } from '@studio/ui/lib/component-atoms.ts';
import { Function, Option, Struct } from 'effect';
import { AsyncResult, type Hydration } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { formatDimensions, formatName, formatSize } from '#src/features/results/model/file-labels.ts';
import { PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { DownloadIcon } from '#src/features/results/ui/download-icon.tsx';
import { ResultDownloadHelp } from '#src/features/results/ui/result-download-help/result-download-help.tsx';
import { ResultFacts } from '#src/features/results/ui/result-facts/result-facts.tsx';
import { ResultLineage } from '#src/features/results/ui/result-lineage/result-lineage.tsx';
import { ResultRepeat } from '#src/features/results/ui/result-repeat/result-repeat.tsx';
import { queryNotice } from '#src/shared/model/call-failure.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';
import { resultInfoQuery } from '#src/shared/rpc/studio-queries.ts';
import { PromptCardSection } from '#src/shared/ui/prompt-card/prompt-card.tsx';

import styles from '#src/features/results/ui/result-details/result-details.module.css';

/**
 * Props of {@link ResultDetails}: the generation it describes and the query results the server loaded for it.
 */
interface ResultDetailsProps {
  readonly address: GenerationRef;
  readonly hydration: readonly Hydration.DehydratedAtom[];
}

/**
 * The query of the generation the props name.
 */
const infoQuery = (props: ResultDetailsProps) => {
  return resultInfoQuery.atom(props.address);
};

/**
 * Whether a notice says the details are still loading rather than why they failed.
 */
const isLoading = (notice: PageNotice) => {
  return !notice.failed;
};

/**
 * The head of the details: their title over the image's format and dimensions at a glance.
 */
export const ResultDetailsHead = (
  handle: Handle<{
    readonly dimensions: string;
    readonly format: string;
  }>,
) => {
  return () => {
    const { dimensions, format } = handle.props;

    return (
      <header class={styles.head}>
        <h2 class={styles.title}>Details</h2>
        <p class={styles.subtitle}>
          {format} · {dimensions}
        </p>
      </header>
    );
  };
};

/**
 * The details of a loaded image: its format and size at a glance, download and repeat side by side, its facts as
 * tiles, the related images, its prompt and the saving help.
 */
export const ResultDetailsContent = (
  handle: Handle<{
    readonly info: typeof ResultInfoSchema.Type;
  }>,
) => {
  return () => {
    const { info } = handle.props;
    const format = formatName(info.mime);
    const dimensions = formatDimensions(info);

    return (
      <div class={styles.content}>
        <ResultDetailsHead dimensions={dimensions} format={format} />
        <div class={styles.actions}>
          <ButtonLink download href={info.downloadUrl} id="download" variant="primary">
            <DownloadIcon />
            Download {format}
          </ButtonLink>
          <ResultRepeat generation={info} />
        </div>
        <ResultFacts dimensions={dimensions} format={format} size={formatSize(info.size)} />
        <ResultLineage lineage={info.lineage} />
        <PromptCardSection label="PROMPT" note={PROMPT_NOTES[info.prompt.source]} text={info.prompt.text} />
        <ResultDownloadHelp />
      </div>
    );
  };
};

/**
 * The details of one finished image, loaded on demand: a loading line, why they could not load, or their content.
 */
export const ResultDetails = (handle: Handle<ResultDetailsProps>) => {
  const info = useQuery(handle, infoQuery, Struct.get('hydration'));

  return () => {
    const result = info();
    const notice = queryNotice(result);

    return Option.match(AsyncResult.value(result), {
      onNone: () => {
        return (
          <output class={styles.status}>
            {Option.exists(notice, isLoading) && <Spinner />}
            {Option.match(notice, {
              onNone: Function.constNull,
              onSome: Struct.get('message'),
            })}
          </output>
        );
      },
      onSome: (loaded) => {
        return <ResultDetailsContent info={loaded} />;
      },
    });
  };
};
