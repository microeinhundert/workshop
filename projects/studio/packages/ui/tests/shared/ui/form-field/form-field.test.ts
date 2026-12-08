// @vitest-environment happy-dom

import { Validation } from '@effect/ui';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect, Option, pipe, String } from 'effect';

import { FORM_FIELD_CONTROL, FormField, FormFieldIdSchema } from '#src/shared/ui/form-field/form-field.ts';

/**
 * A name field, described, and invalid while `invalid` is set.
 */
const nameField = (invalid: boolean) => {
  return renderedView((h) => {
    return h.div.children(
      FormField(h, {
        control: (field) => {
          return field.control(h.input).class(FORM_FIELD_CONTROL).attr('name', 'name');
        },
        props: {
          description: 'Shown on your profile.',
          error: 'Enter your name.',
          id: FormFieldIdSchema.make('name'),
          invalid,
          label: 'Name',
        },
      }),
    );
  });
};

/**
 * A name form that requires a name, submitted empty, so its name field is invalid.
 */
const NameForm = Validation.make({
  name: {
    required: 'Enter your name.',
  },
});

/**
 * A name field that shows the verdict of its validation.
 */
const validatedNameField = renderedView((h) => {
  return h.div.children(
    FormField(h, {
      control: (field) => {
        return field.control(h.input).class(FORM_FIELD_CONTROL).attr('name', 'name');
      },
      props: {
        id: FormFieldIdSchema.make('name'),
        label: 'Name',
        validation: NameForm.validate(
          NameForm.submit(
            NameForm.init({
              name: '',
            }),
          ),
        ).fields.name,
      },
    }),
  );
});

/**
 * The texts of the elements the control points at with `aria-describedby`, in order.
 */
const descriptionsOf = (view: ParentNode) => {
  const ids = pipe(Option.fromNullishOr(view.querySelector('#name')?.getAttribute('aria-describedby')), Option.map(String.split(' ')), Option.getOrElse(Array.empty<string>));

  return Array.map(ids, (id) => {
    return view.querySelector(`[id="${id}"]`)?.textContent;
  });
};

layer(TestHost.layer())('Form field', (it) => {
  it.effect('names its control by its label and points it at its description', () => {
    return Effect.gen(function* () {
      const view = yield* nameField(false);

      assert.strictEqual(view.querySelector('label')?.getAttribute('for'), 'name');
      assert.deepStrictEqual(descriptionsOf(view), ['Shown on your profile.']);
      assert.isNull(view.querySelector('[role="alert"]'));
      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('draws its icon in front of its control, hidden from assistive technology, and makes room for it', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div.children(
          FormField(h, {
            control: (field) => {
              return field.control(h.input).class(FORM_FIELD_CONTROL).attr('name', 'name');
            },
            icon: h.span.attr('data-icon', 'person'),
            props: {
              id: FormFieldIdSchema.make('name'),
              label: 'Name',
            },
          }),
        );
      });

      const icon = view.querySelector('[data-icon="person"]');

      assert.strictEqual(icon?.parentElement?.getAttribute('aria-hidden'), 'true');
      assert.strictEqual(icon?.parentElement?.nextElementSibling?.id, 'name');
      assert.isTrue(pipe(view.querySelector('#name')?.parentElement?.className ?? '', String.includes('prefixed')));
      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('keeps a hidden label for assistive technology and draws it nowhere', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div.children(
          FormField(h, {
            control: (field) => {
              return field.control(h.input).class(FORM_FIELD_CONTROL).attr('name', 'name');
            },
            props: {
              id: FormFieldIdSchema.make('name'),
              label: 'Name',
              labelHidden: true,
            },
          }),
        );
      });

      const label = view.querySelector('label');

      assert.deepStrictEqual([label?.getAttribute('for'), label?.textContent, pipe(label?.className ?? '', String.includes('hidden'))], ['name', 'Name', true]);
    });
  });

  it.effect('draws no icon well while it has no icon', () => {
    return Effect.gen(function* () {
      const view = yield* nameField(false);

      assert.isNull(view.querySelector('[aria-hidden="true"]'));
    });
  });

  it.effect('shows the verdict and the first error of its validation', () => {
    return Effect.gen(function* () {
      const view = yield* validatedNameField;

      assert.strictEqual(view.querySelector('#name')?.getAttribute('aria-invalid'), 'true');
      assert.strictEqual(view.querySelector('[role="alert"]')?.textContent, 'Enter your name.');
    });
  });

  it.effect('marks an invalid control and points it at its error, shown as an alert', () => {
    return Effect.gen(function* () {
      const view = yield* nameField(true);

      assert.strictEqual(view.querySelector('#name')?.getAttribute('aria-invalid'), 'true');
      assert.strictEqual(view.querySelector('[role="alert"]')?.textContent, 'Enter your name.');
      assert.deepStrictEqual(descriptionsOf(view), ['Shown on your profile.', 'Enter your name.']);
      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
