import { Array, Function, HashMap, Match, Option, Predicate, Tuple } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { chainCalls, chainEnd, isInputHandler } from '../../shared/lib/effect-ui/builder-chain-calls.ts';
import { chainTag } from '../../shared/lib/effect-ui/builder-chain-tag.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { staticKeyName, staticString } from '../../shared/lib/static-name.ts';

/**
 * The live state of each form control, by builder tag, that an attribute only seeds and the controlled builder method
 * of the same name keeps.
 */
const CONTROLLED_STATE: HashMap.HashMap<string, readonly string[]> = HashMap.make(['input', ['value', 'checked']], ['textarea', ['value', 'checked']], ['select', ['value', 'checked']], ['option', ['selected']]);

/**
 * The controlled state names that a chain's tag has, empty for a tag that is not a form control.
 */
const controlledNames = (chain: ESTree.Node): readonly string[] => {
  return Option.match(
    Option.flatMap(chainTag(chain), (tag) => {
      return HashMap.get(CONTROLLED_STATE, tag);
    }),
    {
      onNone: Function.constant([]),
      onSome: Function.identity,
    },
  );
};

/**
 * Whether a call is of a member named `name`.
 */
const isCallOf = (node: ESTree.CallExpression, name: string): boolean => {
  return node.callee.type === 'MemberExpression' && Option.contains(memberName(node.callee), name);
};

/**
 * A written attribute that a rule reports: the node that writes it and its name.
 */
type Written = readonly [ESTree.Node, string];

/**
 * The attribute of a name that the names hold, with the node that writes it.
 */
const writtenNamed = (node: ESTree.Node, name: Option.Option<string>, names: readonly string[]): readonly Written[] => {
  return Option.match(
    Option.filter(name, (written) => {
      return Array.contains(names, written);
    }),
    {
      onNone: Function.constant([]),
      onSome: (written) => {
        return [Tuple.make(node, written)];
      },
    },
  );
};

/**
 * The properties of an `attrs` object that name one of the names.
 */
const writtenProperties = (object: ESTree.ObjectExpression, names: readonly string[]): readonly Written[] => {
  return Array.flatMap(object.properties, (property) => {
    return Match.value(property).pipe(
      Match.discriminator('type')('Property', (found) => {
        return writtenNamed(
          property,
          staticKeyName({
            computed: found.computed,
            key: found.key,
          }),
          names,
        );
      }),
      Match.orElse(Function.constant([])),
    );
  });
};

/**
 * The attributes of a call that name one of the names, as their nodes and names: the name argument of
 * `.attr('value', …)` or the properties of `.attrs({ value: … })`.
 */
const writtenAttributes = (node: ESTree.CallExpression, names: readonly string[]): readonly Written[] => {
  return Match.value(node.arguments[0]).pipe(
    Match.when(Predicate.isUndefined, Function.constant([])),
    Match.when(
      {
        type: 'ObjectExpression',
      },
      (object) => {
        if (!isCallOf(node, 'attrs')) {
          return [];
        }

        return writtenProperties(object, names);
      },
    ),
    Match.orElse((first) => {
      if (!isCallOf(node, 'attr')) {
        return [];
      }

      return writtenNamed(first, staticString(first), names);
    }),
  );
};

/**
 * Whether a builder tag is a text box, whose typed text a form reads on submit.
 */
const isTypedTag = (tag: string): boolean => {
  return tag === 'input' || tag === 'textarea';
};

/**
 * Whether a written attribute only seeds a field the form reads on submit: `value` on an `input` or `textarea` whose
 * chain has no `.on('input', …)` handler, so that the Model never holds the typed text and `.value(…)` would need one.
 */
const isInitialOnlyValue = (call: ESTree.CallExpression, name: string): boolean => {
  if (name !== 'value' || !Option.exists(chainTag(call.callee), isTypedTag)) {
    return false;
  }

  return !Array.some(chainCalls(chainEnd(call)), isInputHandler);
};

/**
 * Reports a form control's live state written as an HTML attribute in view code: `value` or `checked` through
 * `.attr(…)` or `.attrs({ … })` on a builder chain that starts at `h.input`, `h.textarea` or `h.select`, and `selected`
 * on `h.option`. An attribute is only the initial value, which a dirty control ignores; the controlled `.value(…)`,
 * `.checked(…)` and `.selected(…)` methods are state the element always shows.
 */
export const preferControlledFormValue = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        Array.forEach(writtenAttributes(node, controlledNames(node.callee)), ([written, name]) => {
          if (isInitialOnlyValue(node, name)) {
            return;
          }

          context.report({
            data: {
              name,
            },
            messageId: 'attributeForControlledState',
            node: written,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Require a form control's live state to be written with the controlled `.value(…)`, `.checked(…)` or `.selected(…)` builder methods, not as an attribute.",
    },
    messages: {
      attributeForControlledState: 'Write `{{name}}` with the controlled `.{{name}}(…)` builder method: the element always shows controlled state, while an attribute is only the initial value, which a dirty control ignores.',
    },
    type: 'problem',
  },
});
