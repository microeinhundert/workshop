import { Html } from '@effect/ui/html';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { Chip } from '@microeinhundert/studio-ui/shared/ui/chip/chip.ts';
import { FORM_FIELD_CONTROL, FormField } from '@microeinhundert/studio-ui/shared/ui/form-field/form-field.ts';
import { SectionTitle } from '@microeinhundert/studio-ui/shared/ui/section-title/section-title.ts';
import { Array, Function, Option, Struct } from 'effect';

import { MAX_NOTES_LENGTH } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SnapshotAssessmentEvents, SnapshotAssessmentMessage, SnapshotAssessmentModel, SnapshotAssessmentProps } from '#src/features/snapshots/ui/snapshot-assessment/snapshot-assessment-messages.ts';

import styles from '#src/features/snapshots/ui/snapshot-assessment/snapshot-assessment.module.css';

/**
 * The ratings a person can give, one (poor) to five (ideal).
 */
const RATINGS = [1, 2, 3, 4, 5];

/**
 * The assessment as the person left it, ready to save: the notes and the rating, which is left out while none is
 * picked.
 */
const assessmentOf = (model: typeof SnapshotAssessmentModel.Type) => {
  return SnapshotAssessmentEvents.RequestedSave({
    notes: model.notes,
    ...Option.match(model.rating, {
      onNone: Function.constant({}),
      onSome: (rating) => {
        return {
          rating,
        };
      },
    }),
  });
};

/**
 * Options of the parts of the assessment's view.
 */
interface SnapshotAssessmentPartOptions {
  /**
   * The assessment's Model and the status of its last save.
   */
  readonly props: typeof SnapshotAssessmentModel.Type & typeof SnapshotAssessmentProps.Type.status;
}

/**
 * Options of {@link SnapshotAssessmentRating}.
 */
interface SnapshotAssessmentRatingOptions {
  /**
   * The rating it picks and whether it is the one held.
   */
  readonly props: {
    readonly isPressed: boolean;
    readonly rating: number;
  };
}

/**
 * One rating button, a toggle chip.
 */
const SnapshotAssessmentRating = (h: Html.H<typeof SnapshotAssessmentMessage.Type>, options: SnapshotAssessmentRatingOptions) => {
  const { isPressed, rating } = options.props;

  return Chip(h, {
    element: h.button.attr('type', 'button'),
    props: {
      label: String(rating),
      size: 'control',
      tone: 'field',
    },
  })
    .key(`rating-${rating}`)
    .attrs({
      'aria-label': `Rate ${rating} of 5`,
      'aria-pressed': String(isPressed),
    })
    .on(
      'click',
      SnapshotAssessmentMessage.PickedRating({
        rating,
      }),
    );
};

/**
 * The five rating buttons, the one held pressed.
 */
const SnapshotAssessmentRatings = (h: Html.H<typeof SnapshotAssessmentMessage.Type>, options: SnapshotAssessmentPartOptions) => {
  return h.div
    .attrs({
      'aria-label': 'Suitability for placing a person by hand, one to five',
      role: 'group',
    })
    .class(styles.ratings)
    .children(
      ...Array.map(RATINGS, (rating) => {
        return SnapshotAssessmentRating(h, {
          props: {
            isPressed: Option.contains(options.props.rating, rating),
            rating,
          },
        });
      }),
    );
};

/**
 * The notes box.
 */
const SnapshotAssessmentNotesField = (h: Html.H<typeof SnapshotAssessmentMessage.Type>, options: SnapshotAssessmentPartOptions) => {
  return FormField(h, {
    control: (field) => {
      return field
        .control(h.textarea)
        .attrs({
          maxlength: `${MAX_NOTES_LENGTH}`,
          name: 'notes',
          rows: '3',
        })
        .value(options.props.notes)
        .class(FORM_FIELD_CONTROL)
        .on('input', ({ value }) => {
          return SnapshotAssessmentMessage.UpdatedNotes({
            notes: value,
          });
        });
    },
    key: 'notes',
    props: {
      label: 'Notes',
    },
  });
};

/**
 * What the assessment says of its last save: that it is under way, or why it failed.
 */
const SnapshotAssessmentStatus = <Msg>(h: Html.H<Msg>, options: SnapshotAssessmentPartOptions) => {
  if (options.props.isSaving) {
    return [h.p.attr('role', 'status').children('Saving…')];
  }

  return Option.match(options.props.failure, {
    onNone: Function.constant([]),
    onSome: (message) => {
      return [h.p.attr('role', 'alert').children(message)];
    },
  });
};

/**
 * The notes box, the button that saves it, and how the last save stands.
 */
const SnapshotAssessmentNotes = (h: Html.H<typeof SnapshotAssessmentMessage.Type>, options: SnapshotAssessmentPartOptions) => {
  return h.div.class(styles.notes).children(
    SnapshotAssessmentNotesField(h, options),
    ButtonControl(h, {
      onPress: SnapshotAssessmentMessage.ClickedSaveNotes(),
      props: {
        type: 'button',
        variant: 'secondary',
      },
    }).children('Save notes'),
    ...SnapshotAssessmentStatus(h, options),
  );
};

/**
 * A person's assessment of a snapshot for placing a person into it by hand: a rating of one to five and free notes,
 * which live with the snapshot's favorite. A rating is asked to be saved as it is picked, the notes when the person
 * presses to save them; the page that holds the assessment saves them, so the save outlives the lightbox, and tells the
 * assessment how it stands. A snapshot that is no favorite asks to be saved as one first.
 */
export const SnapshotAssessment = Html.component({
  events: SnapshotAssessmentEvents,
  message: SnapshotAssessmentMessage,
  model: SnapshotAssessmentModel,
  name: 'SnapshotAssessment',
  props: SnapshotAssessmentProps,
}).make({
  init: ($) => {
    return {
      notes: Option.match($.props.initialFavorite, {
        onNone: Function.constant(''),
        onSome: ({ notes }) => {
          return notes;
        },
      }),
      rating: Option.flatMapNullishOr($.props.initialFavorite, ({ rating }) => {
        return rating;
      }),
    };
  },
  update: {
    ClickedSaveNotes: ($) => {
      return $.emit(assessmentOf($.model));
    },
    PickedRating: ($, { rating }) => {
      const picked = {
        ...$.model,
        rating: Option.filter(Option.some(rating), (next) => {
          return !Option.contains($.model.rating, next);
        }),
      };

      return $.evolve({
        rating: picked.rating,
      }).emit(assessmentOf(picked));
    },
    UpdatedNotes: ($, { notes }) => {
      return $.evolve({
        notes,
      });
    },
  },
  view: (h, model) => {
    if (Option.isNone(h.props.initialFavorite)) {
      return h.section.class(styles.assessment).children(SectionTitle(h).children('Suitability'), h.p.class(styles.hint).children('Save this snapshot as a favorite (F) to rate it and keep notes.'));
    }

    const props = Struct.assign(model, h.props.status);

    return h.section.class(styles.assessment).children(
      SectionTitle(h).children('Suitability for placing a person by hand'),
      SnapshotAssessmentRatings(h, {
        props,
      }),
      SnapshotAssessmentNotes(h, {
        props,
      }),
    );
  },
});
