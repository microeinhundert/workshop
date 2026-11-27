import { AlertIcon } from '@studio/icons/alert.tsx';
import { DownloadIcon } from '@studio/icons/download.tsx';
import { Button, ButtonLink } from '@studio/ui/components/button/button.tsx';
import { Skeleton } from '@studio/ui/components/skeleton/skeleton.tsx';
import { useQuery } from '@studio/ui/lib/component-atoms.ts';
import { type ComponentProgram, onEvent } from '@studio/ui/lib/component-programs.ts';
import { Effect, Function, Option, Struct } from 'effect';
import { AsyncResult, Atom, type Hydration } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { formatDimensions, formatName, formatSize } from '#src/features/results/model/file-labels.ts';
import { PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { ResultFacts, ResultFactsPending } from '#src/features/results/ui/result-facts/result-facts.remix.tsx';
import { ResultLayout } from '#src/features/results/ui/result-layout/result-layout.remix.tsx';
import { ResultLineage } from '#src/features/results/ui/result-lineage/result-lineage.remix.tsx';
import { ResultPrompt } from '#src/features/results/ui/result-prompt.remix.tsx';
import { ResultReferences, ResultReferencesPending } from '#src/features/results/ui/result-references/result-references.remix.tsx';
import { ResultRepeat } from '#src/features/results/ui/result-repeat/result-repeat.remix.tsx';
import { queryNotice } from '#src/shared/model/call-failure.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';
import { resultInfoQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { PromptCardPending } from '#src/shared/ui/prompt-card/prompt-card.remix.tsx';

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
 * The head of the details: their title over the image's format and dimensions at a glance.
 */
const ResultDetailsHead = (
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
 * tiles, the related images, its prompt with its citations as reference chips, the reference images and the layout
 * boxes.
 */
const ResultDetailsContent = (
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
        <ResultPrompt details={info} label="Prompt" notes={PROMPT_NOTES} />
        <ResultReferences references={info.references} />
        <ResultLayout details={info} image={info.previewUrl} />
      </div>
    );
  };
};

/**
 * The details while they load, drawn in the form they will take: the title over the line the format will stand on,
 * the two actions as placeholders, then the facts, the prompt and the references, each with its real heading and
 * placeholders only where its content is not known yet, so nothing moves when the details arrive. The loading notice
 * is for screen readers.
 */
const ResultDetailsSkeleton = (
  handle: Handle<{
    readonly message: string;
  }>,
) => {
  return () => {
    return (
      <div aria-busy="true" class={styles.content}>
        <header class={styles.head}>
          <h2 class={styles.title}>Details</h2>
          <Skeleton class={styles.pendingSubtitle} form="line" width="third" />
        </header>
        <div class={styles.actions}>
          <Skeleton form="pill" />
          <Skeleton form="pill" />
        </div>
        <ResultFactsPending />
        <PromptCardPending label="Prompt" />
        <ResultReferencesPending />
        <output class={styles.status}>{handle.props.message}</output>
      </div>
    );
  };
};

/**
 * Props of {@link ResultDetailsFailure}: why the details could not load and the program that loads them again.
 */
interface ResultDetailsFailureProps {
  readonly message: string;
  readonly onRetry: ComponentProgram;
}

/**
 * Why the details could not load, under an alert icon in a danger-tinted lens, with the button that loads them again.
 */
const ResultDetailsFailure = (handle: Handle<ResultDetailsFailureProps>) => {
  const retry = onEvent(handle, 'click', () => {
    return handle.props.onRetry;
  });

  return () => {
    return (
      <div class={styles.failure}>
        <span class={styles.alert}>
          <AlertIcon />
        </span>
        <p class={styles.failureTitle}>Details unavailable</p>
        <output class={styles.message}>{handle.props.message}</output>
        <Button id="details-retry" mix={retry} type="button" variant="secondary">
          Try again
        </Button>
      </div>
    );
  };
};

/**
 * What the details show while they have no content: why they could not load with a way to try again, or their
 * skeleton while they load.
 */
const pendingDetails = (notice: PageNotice, retry: ComponentProgram) => {
  if (notice.failed) {
    return <ResultDetailsFailure message={notice.message} onRetry={retry} />;
  }

  return <ResultDetailsSkeleton message={notice.message} />;
};

/**
 * The details of one finished image, loaded on demand: their skeleton while they load, why they could not load with
 * a way to try again, or their content.
 */
export const ResultDetails = (handle: Handle<ResultDetailsProps>) => {
  const info = useQuery(handle, infoQuery, Struct.get('hydration'));

  const retry = Effect.suspend(() => {
    return Atom.refresh(infoQuery(handle.props));
  });

  return () => {
    const result = info();

    return Option.match(AsyncResult.value(result), {
      onNone: () => {
        return Option.match(queryNotice(result), {
          onNone: Function.constNull,
          onSome: (notice) => {
            return pendingDetails(notice, retry);
          },
        });
      },
      onSome: (loaded) => {
        return <ResultDetailsContent info={loaded} />;
      },
    });
  };
};
