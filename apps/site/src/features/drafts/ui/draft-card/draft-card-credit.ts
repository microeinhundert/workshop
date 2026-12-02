import type { Html } from '@effect/ui/html';
import { AlertIcon } from '@microeinhundert/studio-icons/shared/ui/alert.ts';
import { SectionTitle } from '@microeinhundert/studio-ui/shared/ui/section-title/section-title.ts';
import { Function, Option } from 'effect';

import type { DraftCard } from '#src/features/drafts/model/draft-card.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardCredit}: the card whose scene credit it shows, as its `props`.
 */
export interface DraftCardCreditOptions {
  readonly props: {
    readonly card: DraftCard;
  };
}

/**
 * Options of {@link DraftCardShareAlike}: the warning of the scene's licence, if it has one, as its `props`.
 */
interface DraftCardShareAlikeOptions {
  readonly props: {
    readonly warning: string | undefined;
  };
}

/**
 * The warning of a share-alike scene, set apart from the credit so it is not missed; nothing for a scene without one.
 */
const DraftCardShareAlike = <Msg>(h: Html.H<Msg>, options: DraftCardShareAlikeOptions) => {
  return Option.match(Option.fromUndefinedOr(options.props.warning), {
    onNone: Function.constant([]),
    onSome: (text) => {
      return [
        h.p
          .attr('role', 'note')
          .class(styles.warning)
          .children(AlertIcon(h), h.span.children(h.strong.children('Share-alike. '), text)),
      ];
    },
  });
};

/**
 * Where the scene photograph comes from: its attribution and source page, and the share-alike warning when its licence
 * asks for adaptations to be shared alike. Nothing for a scene that is no snapshot.
 */
export const DraftCardCredit = <Msg>(h: Html.H<Msg>, options: DraftCardCreditOptions) => {
  return Option.match(Option.fromUndefinedOr(options.props.card.sceneCredit), {
    onNone: Function.constant([]),
    onSome: ({ attribution, sourceUrl, warning }) => {
      return [
        h.div.class(styles.section).children(
          SectionTitle(h).children('Scene credit'),
          h.p.class(styles.credit).children(h.span.children(attribution), h.span.class(styles.source).children(sourceUrl)),
          ...DraftCardShareAlike(h, {
            props: {
              warning,
            },
          }),
        ),
      ];
    },
  });
};
