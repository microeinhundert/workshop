import { PrivacyDot } from '@studio/ui/components/privacy-dot/privacy-dot.tsx';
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
export const ResultFactsRow = (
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
 * The facts about the finished image: the model that made it, its format, its pixel dimensions and its file size.
 */
export const ResultFacts = (handle: Handle<ResultFactsProps>) => {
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
