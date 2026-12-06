import type { Html } from '@effect/ui/html';
import { Predicate } from 'effect';

import type { SceneCredit } from '#src/shared/model/scene-credit.ts';

import styles from '#src/features/results/ui/result-credit/result-credit.module.css';

/**
 * Options of {@link ResultCreditWarning}.
 */
interface ResultCreditWarningOptions {
  /**
   * The warning, none for a scene that asks no share-alike.
   */
  readonly props: string | undefined;
}

/**
 * The share-alike warning, announced as a note; nothing for a scene that asks no share-alike.
 */
const ResultCreditWarning = <Msg>(h: Html.H<Msg>, options: ResultCreditWarningOptions) => {
  if (Predicate.isUndefined(options.props)) {
    return [];
  }

  return [
    h.p
      .attrs({
        id: 'scene-warning',
        role: 'note',
      })
      .class(styles.warning)
      .children(options.props),
  ];
};

/**
 * Options of {@link ResultCredit}.
 */
export interface ResultCreditOptions {
  /**
   * The credit of the scene, none when the scene came from no snapshot.
   */
  readonly props: SceneCredit | undefined;
}

/**
 * The credit of the composite's scene: the credit line beside a link to the photograph's page, and for a share-alike
 * scene the warning that the composite carries share-alike obligations; nothing when the scene came from no snapshot.
 */
export const ResultCredit = <Msg>(h: Html.H<Msg>, options: ResultCreditOptions) => {
  const credit = options.props;

  if (Predicate.isUndefined(credit)) {
    return [];
  }

  return [
    h.section
      .attr('aria-labelledby', 'result-credit-title')
      .class(styles.credit)
      .children(
        h.h2.attr('id', 'result-credit-title').class(styles.label).children('Scene credit'),
        h.p.class(styles.attribution).children(
          h.span.attr('id', 'scene-attribution').children(credit.attribution),
          h.a
            .attrs({
              href: credit.sourceUrl,
              id: 'scene-source',
              rel: 'noreferrer',
            })
            .children('Source page'),
        ),
        ...ResultCreditWarning(h, {
          props: credit.warning,
        }),
      ),
  ];
};
