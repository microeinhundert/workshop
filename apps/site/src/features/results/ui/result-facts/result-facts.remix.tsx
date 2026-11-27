import { PrivacyDot } from '@studio/ui/components/privacy-dot/privacy-dot.tsx';
import { Skeleton } from '@studio/ui/components/skeleton/skeleton.tsx';
import type { Handle, RemixNode } from 'remix/component';

import styles from '#src/features/results/ui/result-facts/result-facts.module.css';

/**
 * Props of {@link ResultFacts}: the image's format, pixel dimensions and file size, as labels.
 */
interface ResultFactsProps {
  readonly dimensions: string;
  readonly format: string;
  readonly size: string;
}

/**
 * One fact about the image: its name and its value.
 */
const ResultFactsRow = (
  handle: Handle<{
    readonly children: RemixNode;
    readonly term: string;
  }>,
) => {
  return () => {
    return (
      <div class={styles.row}>
        <dt>{handle.props.term}</dt>
        <dd>{handle.props.children}</dd>
      </div>
    );
  };
};

/**
 * Props of {@link ResultFactsList}: the format, the pixel dimensions and the file size as the content of their tiles.
 */
interface ResultFactsListProps {
  readonly dimensions: RemixNode;
  readonly format: RemixNode;
  readonly size: RemixNode;
}

/**
 * The section of facts about an image under its label: the model, which every image shares, and the three facts that
 * are its own.
 */
const ResultFactsList = (handle: Handle<ResultFactsListProps>) => {
  return () => {
    const { props } = handle;

    return (
      <section aria-labelledby="result-facts-title" class={styles.facts}>
        <h2 class={styles.label} id="result-facts-title">
          About the file
        </h2>
        <dl class={styles.list}>
          <ResultFactsRow term="Model">
            <span class={styles.model}>
              <PrivacyDot />
              <span>BFL FLUX 3 Image</span>
            </span>
          </ResultFactsRow>
          <ResultFactsRow term="Format">{props.format}</ResultFactsRow>
          <ResultFactsRow term="Dimensions">{props.dimensions}</ResultFactsRow>
          <ResultFactsRow term="File size">{props.size}</ResultFactsRow>
        </dl>
      </section>
    );
  };
};

/**
 * The facts about the finished image: the model that made it, its format, its pixel dimensions and its file size.
 */
export const ResultFacts = (handle: Handle<ResultFactsProps>) => {
  return () => {
    const { props } = handle;

    return <ResultFactsList dimensions={props.dimensions} format={props.format} size={props.size} />;
  };
};

/**
 * The facts about an image while they load: the same tiles under the same names, with the model already named and a
 * placeholder where each of the image's own facts will stand.
 */
export const ResultFactsPending = () => {
  return () => {
    return <ResultFactsList dimensions={<Skeleton class={styles.pending} form="line" width="wide" />} format={<Skeleton class={styles.pending} form="line" width="third" />} size={<Skeleton class={styles.pending} form="line" width="half" />} />;
  };
};
