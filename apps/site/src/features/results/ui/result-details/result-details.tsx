import { Button, ButtonLink } from '@studio/ui/components/button/button.tsx';
import { Skeleton, type SkeletonWidth } from '@studio/ui/components/skeleton/skeleton.tsx';
import { useQuery } from '@studio/ui/lib/component-atoms.ts';
import { type ComponentProgram, onEvent } from '@studio/ui/lib/component-programs.ts';
import { Array, Effect, Function, Option, Struct } from 'effect';
import { AsyncResult, Atom, type Hydration } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { formatDimensions, formatName, formatSize } from '#src/features/results/model/file-labels.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { DownloadIcon } from '#src/features/results/ui/download-icon.tsx';
import { ResultDownloadHelp } from '#src/features/results/ui/result-download-help/result-download-help.tsx';
import { ResultFacts } from '#src/features/results/ui/result-facts/result-facts.tsx';
import { ResultLayout } from '#src/features/results/ui/result-layout/result-layout.tsx';
import { ResultLineage } from '#src/features/results/ui/result-lineage/result-lineage.tsx';
import { ResultPrompt } from '#src/features/results/ui/result-prompt.tsx';
import { ResultReferences } from '#src/features/results/ui/result-references/result-references.tsx';
import { ResultRepeat } from '#src/features/results/ui/result-repeat/result-repeat.tsx';
import { queryNotice } from '#src/shared/model/call-failure.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';
import { resultInfoQuery } from '#src/shared/rpc/studio-queries.ts';
import { AlertIcon } from '#src/shared/ui/alert-icon.tsx';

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
 * How wide each line of the prompt is that the skeleton of the details shows: two full lines and a shorter last one.
 */
const PROMPT_LINE_WIDTHS: readonly SkeletonWidth[] = ['full', 'full', 'half'];

/**
 * How many fact tiles the skeleton of the details shows, two rows of two.
 */
const FACT_TILES = 4;

/**
 * How many reference tiles the skeleton of the details shows: the scene, the person and one further reference, one
 * row of the reference grid.
 */
const REFERENCE_TILES = 3;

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
 * tiles, the related images, its prompt with its citations as reference chips, the reference images, the layout
 * boxes and the saving help.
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
        <ResultPrompt prompt={info.prompt} references={info.references} />
        <ResultReferences references={info.references} />
        <ResultLayout dimensions={info} layout={info.layout} references={info.references} />
        <ResultDownloadHelp />
      </div>
    );
  };
};

/**
 * The lower part of the details while they load: the fact tiles, the lines of the prompt and a row of reference
 * tiles.
 */
export const ResultDetailsSkeletonFacts = () => {
  return () => {
    return [
      <div class={styles.tiles} key="tiles">
        {Array.makeBy(FACT_TILES, (index) => {
          return <Skeleton class={styles.tile} form="block" key={index} />;
        })}
      </div>,
      <div class={styles.lines} key="lines">
        {Array.map(PROMPT_LINE_WIDTHS, (width, index) => {
          return <Skeleton form="line" key={index} width={width} />;
        })}
      </div>,
      <div class={styles.references} key="references">
        {Array.makeBy(REFERENCE_TILES, (index) => {
          return <Skeleton form="block" key={index} />;
        })}
      </div>,
    ];
  };
};

/**
 * The details while they load, drawn in their own form: the title, the format line, the two actions, the fact tiles,
 * the prompt and the reference tiles as shimmering placeholders, with the loading notice for screen readers.
 */
export const ResultDetailsSkeleton = (
  handle: Handle<{
    readonly message: string;
  }>,
) => {
  return () => {
    return (
      <div aria-busy="true" class={styles.content}>
        <header class={styles.head}>
          <h2 class={styles.title}>Details</h2>
          <Skeleton form="line" width="third" />
        </header>
        <div class={styles.actions}>
          <Skeleton form="pill" />
          <Skeleton form="pill" />
        </div>
        <ResultDetailsSkeletonFacts />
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
export const ResultDetailsFailure = (handle: Handle<ResultDetailsFailureProps>) => {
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
