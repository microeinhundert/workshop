// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect, Function, Schema } from 'effect';

import { FormControl } from '#src/shared/ui/form/form.ts';

/**
 * What the sign-up page under test hears: its form submitted with a name.
 */
const SignUpMessage = UiSchema.TaggedEnum({
  SubmittedSignUp: {
    name: Schema.String,
  },
});

/**
 * A page whose sign-up form posts to `/sign-up` without JavaScript and, with it, shows the name it was submitted with.
 */
const SignUp = Html.component({
  message: SignUpMessage,
  model: Schema.String,
  name: 'SignUp',
}).make({
  init: Function.constant(''),
  update: {
    SubmittedSignUp: ($, { name }) => {
      return $.set(name);
    },
  },
  view: (h, name) => {
    return h.main.children(
      FormControl(h, {
        onSubmit: ({ fields }) => {
          return SignUpMessage.SubmittedSignUp({
            name: fields.name ?? '',
          });
        },
        view: (form) => {
          return form
            .root(h.form)
            .attrs({
              action: '/sign-up',
              method: 'post',
            })
            .children(
              h.input
                .attrs({
                  name: 'name',
                  type: 'hidden',
                })
                .value('Ada'),
              h.button.attr('type', 'submit').children('Sign up'),
            );
        },
      }),
      h.output.children(name),
    );
  },
});

/**
 * A page whose filter form applies its fields as they change, so its form takes no submit message, and whose output
 * shows `none` until a message reaches it.
 */
const Filters = Html.component({
  message: SignUpMessage,
  model: Schema.String,
  name: 'Filters',
}).make({
  init: Function.constant('none'),
  update: {
    SubmittedSignUp: ($, { name }) => {
      return $.set(name);
    },
  },
  view: (h, name) => {
    return h.main.children(
      FormControl(h, {
        view: (form) => {
          return form.root(h.form).children(h.button.attr('type', 'submit').children('Apply'));
        },
      }),
      h.output.children(name),
    );
  },
});

layer(TestHost.layer())('Form play', (it) => {
  it.effect('sends nothing on submit when it takes no submit message', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(Filters, {});

      yield* play.submit(Locator.tag('form'));

      yield* play.expect(Locator.tag('output')).toHaveText('none');
    });
  });

  it.effect('keeps its action and leaves validation to the page', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(SignUp, {});

      yield* play.expect(Locator.tag('form')).toHaveAttributes({
        action: '/sign-up',
        method: 'post',
        novalidate: '',
      });
    });
  });

  it.effect('sends its submit with the named fields', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(SignUp, {});

      yield* play.submit(Locator.tag('form'));

      yield* play.expect(Locator.tag('output')).toHaveText('Ada');
    });
  });
});
