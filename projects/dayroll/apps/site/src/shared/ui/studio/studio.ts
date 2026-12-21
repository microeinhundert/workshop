import { Subscription } from '@effect/ui';
import { Button, Checkbox } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { Array, Predicate, Schema, Stream } from 'effect';

import { messages } from '#src/shared/api/host.ts';
import { brief, wording } from '#src/shared/model/brief.ts';
import { Sheet } from '#src/shared/model/sheet.ts';
import { Copy, FollowUp } from '#src/shared/ui/studio/studio-commands.ts';
import { Message } from '#src/shared/ui/studio/studio-messages.ts';

/**
 * A standalone view edits a brief. A tool result replaces it with the requested sheet.
 */
const StudioDef = Html.component({
  message: Message,
  model: Schema.Struct({
    locks: Schema.Array(Schema.String),
    mode: Schema.String,
    notes: Schema.String,
    notice: Schema.String,
    sheet: Schema.NullOr(Sheet),
  }),
  name: 'Studio',
  props: Schema.Struct({
    language: Schema.String,
  }),
});

/**
 * Each control owns one named lock so the same label appears in the copied instructions.
 */
const lockControls = StudioDef.view((h, model) => {
  const labels = wording(h.props.language);

  return h.fieldset(
    h.legend(labels.keep),
    Array.map(labels.locks, (name) => {
      return Checkbox(h, {
        key: name,
        onEmit: {
          Toggled: ({ checked }) => {
            return Message.ToggledLock({
              checked,
              name,
            });
          },
        },
        props: {
          checked: Array.contains(model.locks, name),
          name,
        },
        view: (checkbox) => {
          return h.label(checkbox.root(h.button.class('lock')).children(checkbox.indicator(h.span).children('✓')), name);
        },
      });
    }),
  );
});

/**
 * Choose how much direction the photographer receives.
 */
const direction = StudioDef.view((h) => {
  const labels = wording(h.props.language);

  return h.div.class('line').children(
    h.label.attr('for', 'mode').children(labels.direction),
    h.select
      .attr('id', 'mode')
      .on('change', ({ value }) => {
        return Message.SelectedMode({
          mode: value,
        });
      })
      .children(
        Array.map(labels.modes, (mode) => {
          return h.option(mode);
        }),
      ),
  );
});

/**
 * Keep the notes field controlled while locks change.
 */
const noteField = StudioDef.view((h, model) => {
  const labels = wording(h.props.language);

  return h.div(
    h.label.attr('for', 'notes').children(labels.notes),
    h.textarea
      .attrs({
        id: 'notes',
        placeholder: labels.example,
        rows: '3',
      })
      .value(model.notes)
      .on('input', ({ value }) => {
        return Message.UpdatedNotes({
          notes: value,
        });
      }),
  );
});

/**
 * Each alternative keeps its own action next to its source.
 */
const gallery = StudioDef.view((h, model) => {
  return h.div.class('grid').children(
    Array.map(model.sheet?.items ?? [], (item) => {
      return h.article(
        Predicate.isNotUndefined(item.image) &&
          h.img.attrs({
            alt: item.name,
            referrerpolicy: 'no-referrer',
            src: item.image,
          }),
        h.strong(item.name),
        h.p(item.detail ?? ''),
        Predicate.isNotUndefined(item.link) &&
          h.a
            .attrs({
              href: item.link,
              rel: 'noreferrer',
              target: '_blank',
            })
            .children(wording(h.props.language).open),
        Button(h, {
          onPress: Message.RequestedAction({
            text: item.action,
          }),
        }).children(item.action),
      );
    }),
  );
});

/**
 * The photographer notes and lock choices stay local until the user copies them.
 */
const editor = StudioDef.view((h, model) => {
  const labels = wording(h.props.language);

  return h.div(
    h.h1(labels.title),
    h.p(labels.intro),
    direction(h, model),
    lockControls(h, model),
    noteField(h, model),
    h.div.class('line').children(
      h.small(labels.private),
      Button(h, {
        onPress: Message.RequestedCopy(),
      })
        .class('primary')
        .children(labels.copy),
    ),
    h.details(h.summary(labels.privacy), h.p(labels.details)),
  );
});

/**
 * Result links and imagery come only from the validated HTTPS fields.
 */
const results = StudioDef.view((h, model) => {
  const sheet = model.sheet;

  if (Predicate.isNull(sheet)) {
    return editor(h, model);
  }

  return h.div(
    h.h1(sheet.title),
    h.p(sheet.caption),
    gallery(h, model),
    h.div.class('actions').children(
      Array.map(sheet.actions, (text) => {
        return Button(h, {
          onPress: Message.RequestedAction({
            text,
          }),
        }).children(text);
      }),
    ),
  );
});

/**
 * The subscription is scoped to the mounted Studio.
 */
export const Studio = StudioDef.make({
  init: ({ props }) => {
    const labels = wording(props.language);

    return {
      locks: Array.take(labels.locks, 2),
      mode: labels.modes[0] ?? '',
      notes: '',
      notice: '',
      sheet: null,
    };
  },
  subscriptions: ({ props }) => {
    return [
      Subscription.make('host', props.language, () => {
        return messages.pipe(
          Stream.map((event) => {
            if (event.method === 'ui/notifications/tool-result' && Predicate.isNotUndefined(event.params)) {
              return Message.ReceivedSheet({
                sheet: event.params.structuredContent,
              });
            }

            return Message.DisplayedNotice({
              notice: Predicate.isNotUndefined(event.error) ? wording(props.language).retry : '',
            });
          }),
        );
      }),
    ];
  },
  update: {
    DisplayedNotice: ($, { notice }) => {
      return $.evolve({
        notice,
      });
    },
    ReceivedSheet: ($, { sheet }) => {
      return $.evolve({
        notice: '',
        sheet,
      });
    },
    RequestedAction: ($, { text }) => {
      return $.run(
        FollowUp.make({
          text,
        }),
      );
    },
    RequestedCopy: ($) => {
      const labels = wording($.props.language);

      return $.run(
        Copy.make({
          success: labels.copied,
          text: brief(labels.keep, $.model),
        }),
      );
    },
    SelectedMode: ($, { mode }) => {
      return $.evolve({
        mode,
      });
    },
    ToggledLock: ($, { checked, name }) => {
      return $.evolve({
        locks: checked
          ? Array.append($.model.locks, name)
          : Array.filter($.model.locks, (lock) => {
              return lock !== name;
            }),
      });
    },
    UpdatedNotes: ($, { notes }) => {
      return $.evolve({
        notes,
      });
    },
  },
  view: (h, model) => {
    return h.div(results(h, model), h.output.attr('role', 'status').children(model.notice));
  },
});
