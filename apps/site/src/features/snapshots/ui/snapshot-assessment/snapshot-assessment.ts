import { Command, Component } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { FORM_FIELD_CONTROL, FormField } from '@studio/ui/shared/ui/form-field/form-field.ts';
import { Array, Function, Option, Schema } from 'effect';

import { MAX_NOTES_LENGTH, type SnapshotAssessmentSchema, SnapshotNotesSchema, SnapshotRatingSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SnapshotAssessmentMessage, SnapshotAssessmentModel, SnapshotAssessmentProps } from '#src/features/snapshots/ui/snapshot-assessment/snapshot-assessment-messages.ts';
import { SNAPSHOT_FAVORITES_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';

import styles from '#src/features/snapshots/ui/snapshot-assessment/snapshot-assessment.module.css';

/**
 * The ratings a person can give, one (poor) to five (ideal).
 */
const RATINGS = [1, 2, 3, 4, 5];

/**
 * The assessment as the person left it, ready to save: the snapshot's id, the notes and the rating, which is left out
 * while none is picked.
 */
const assessmentOf = (props: typeof SnapshotAssessmentProps.Type, model: typeof SnapshotAssessmentModel.Type) => {
  return {
    id: props.id,
    notes: model.notes,
    ...Option.match(model.rating, {
      onNone: Function.constant({}),
      onSome: (rating) => {
        return {
          rating,
        };
      },
    }),
  };
};

/**
 * Saves a favorite's rating and notes, one at a time in the order they were issued, so the last assessment is the one
 * saved; once a run ends the saved favorites refetch. It answers with the assessment's own message, a failure included.
 */
export class SaveAssessment extends Command.Service<SaveAssessment>()('@studio/site/features/snapshots/ui/snapshot-assessment/snapshot-assessment/SaveAssessment', {
  args: {
    id: SnapshotIdSchema,
    notes: SnapshotNotesSchema,
    rating: Schema.optionalKey(SnapshotRatingSchema),
  },
  group: ['id'],
  invalidates: () => {
    return [SNAPSHOT_FAVORITES_TAG];
  },
  mode: 'queue',
  success: SnapshotAssessmentMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (assessment: typeof SnapshotAssessmentSchema.Type) => {
        return studioRpcClient.AssessSnapshot(assessment).pipe(
          settleCall({
            onFailure: (message) => {
              return SnapshotAssessmentMessage.FailedSaveAssessment({
                message,
              });
            },
            onSuccess: () => {
              return SnapshotAssessmentMessage.SucceededSaveAssessment();
            },
          }),
        );
      };
    }),
  );
}

/**
 * Options of the parts of the assessment's view: the assessment's Model, as their `props`.
 */
interface SnapshotAssessmentPartOptions {
  readonly props: typeof SnapshotAssessmentModel.Type;
}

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
        return h.button
          .key(`rating-${rating}`)
          .attrs({
            'aria-label': `Rate ${rating} of 5`,
            'aria-pressed': String(Option.contains(options.props.rating, rating)),
            type: 'button',
          })
          .class(styles.rating)
          .on(
            'click',
            SnapshotAssessmentMessage.PickedRating({
              rating,
            }),
          )
          .children(String(rating));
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
 * The notes box, the button that saves it and why the last save failed, if it did.
 */
const SnapshotAssessmentNotes = (h: Html.H<typeof SnapshotAssessmentMessage.Type>, options: SnapshotAssessmentPartOptions) => {
  return h.div.class(styles.notes).children(
    SnapshotAssessmentNotesField(h, options),
    h.button.attr('type', 'button').class(styles.save).on('click', SnapshotAssessmentMessage.ClickedSaveNotes()).children('Save notes'),
    ...Option.match(options.props.failure, {
      onNone: Function.constant([]),
      onSome: (message) => {
        return [h.p.attr('role', 'alert').children(message)];
      },
    }),
  );
};

/**
 * A person's assessment of a snapshot for placing a person into it by hand: a rating of one to five and free notes,
 * saved on the snapshot's favorite. A rating is saved as it is picked, the notes when the person presses to save them;
 * a snapshot that is no favorite asks to be saved as one first, since a rating and notes live with a favorite.
 */
export const SnapshotAssessmentNoDeps = Html.component({
  message: SnapshotAssessmentMessage,
  model: SnapshotAssessmentModel,
  name: 'SnapshotAssessment',
  props: SnapshotAssessmentProps,
}).make({
  init: ($) => {
    return {
      failure: Option.none(),
      notes: Option.match($.props.favorite, {
        onNone: Function.constant(''),
        onSome: ({ notes }) => {
          return notes;
        },
      }),
      rating: Option.flatMapNullishOr($.props.favorite, ({ rating }) => {
        return rating;
      }),
    };
  },
  update: {
    ClickedSaveNotes: ($) => {
      return $.evolve({
        failure: Option.none(),
      }).run(SaveAssessment.make(assessmentOf($.props, $.model)));
    },
    FailedSaveAssessment: ($, { message }) => {
      return $.evolve({
        failure: Option.some(message),
      });
    },
    PickedRating: ($, { rating }) => {
      const picked = {
        ...$.model,
        rating: Option.filter(Option.some(rating), (next) => {
          return !Option.contains($.model.rating, next);
        }),
      };

      return $.evolve({
        failure: Option.none(),
        rating: picked.rating,
      }).run(SaveAssessment.make(assessmentOf($.props, picked)));
    },
    SucceededSaveAssessment: ($) => {
      return $.model;
    },
    UpdatedNotes: ($, { notes }) => {
      return $.evolve({
        notes,
      });
    },
  },
  view: (h, model) => {
    if (Option.isNone(h.props.favorite)) {
      return h.section.class(styles.assessment).children(h.h3.class(styles.title).children('Suitability'), h.p.children('Save this snapshot as a favorite (F) to rate it and keep notes.'));
    }

    return h.section.class(styles.assessment).children(
      h.h3.class(styles.title).children('Suitability for placing a person by hand'),
      SnapshotAssessmentRatings(h, {
        props: model,
      }),
      SnapshotAssessmentNotes(h, {
        props: model,
      }),
    );
  },
});

/**
 * The assessment, saving through the Studio RPC client the entry provides.
 */
export const SnapshotAssessment = SnapshotAssessmentNoDeps.pipe(Component.provide(SaveAssessment.layer));
