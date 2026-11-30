import { UiSchema, type View } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Array, Schema } from 'effect';

/**
 * What the submission host is told: the view sent the message it was given for the named submission.
 */
const SubmissionHostMessage = UiSchema.TaggedEnum({
  Sent: {
    name: Schema.String,
  },
});

/**
 * A message of the submission host.
 */
type SubmissionHostMessage = typeof SubmissionHostMessage.Type;

/**
 * A view that sends messages, drawn with the message the host makes for each named submission.
 */
export type SendingView = (h: Html.H<SubmissionHostMessage>, sent: (name: string) => SubmissionHostMessage) => View.Content<SubmissionHostMessage>;

/**
 * A component that renders one view that sends messages, and lists the names of the messages it was sent, in order,
 * in the element with the test id `sent`, so a play can check which forms a view submits.
 */
export const submissionHost = (view: SendingView) => {
  return Html.component({
    message: SubmissionHostMessage,
    model: Schema.Struct({
      sent: Schema.Array(Schema.String),
    }),
    name: 'SubmissionHost',
  }).make({
    init: () => {
      return {
        sent: [],
      };
    },
    update: ($, { name }) => {
      return {
        sent: Array.append($.model.sent, name),
      };
    },
    view: (h, model) => {
      return h.div(
        view(h, (name) => {
          return SubmissionHostMessage.Sent({
            name,
          });
        }),
        h.output.attr('data-testid', 'sent').children(Array.join(model.sent, ',')),
      );
    },
  });
};
