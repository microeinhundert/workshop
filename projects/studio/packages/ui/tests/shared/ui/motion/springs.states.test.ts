import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Filter, Function, Option, pipe, Predicate, Record, Result, String } from 'effect';

import { declarationsOf, type StylesheetRule, stylesheetRules } from '#tests/helpers/stylesheet-rules.ts';

/**
 * A selector part that names a state a person brings an element into: under the pointer, pressed, or the current,
 * pressed, checked, selected or expanded one of a set.
 */
const STATE_PATTERN = /:hover|:active|\[aria-(?:current|pressed|checked|selected|expanded)/u;

/**
 * The selector parts that name a state rather than the element, left out to find the element a rule styles.
 */
const STATE_PARTS_PATTERN = /:hover|:focus-visible|:focus|:active|:disabled|:not\([^)]*\)|\[aria-[^\]]*\]|\[data-[^\]]*\]/gu;

/**
 * A reference to a custom property, as its name.
 */
const VARIABLE_PATTERN = /var\((--[\w-]+)[^)]*\)/u;

/**
 * The properties a state may change at once: those that do not draw anything, and custom properties.
 */
const UNDRAWN = ['cursor', 'pointer-events', 'transition'];

/**
 * The element a selector styles: its last compound, without the states it names.
 */
const styledElement = (selector: string) => {
  return pipe(selector, String.split(/\s+|>/u), Array.lastNonEmpty, String.replaceAll(STATE_PARTS_PATTERN, ''));
};

/**
 * The selectors of a rule, one by one.
 */
const selectorsOf = (rule: StylesheetRule) => {
  return pipe(rule.selector, String.split(','), Array.map(String.trim));
};

/**
 * The rules of a stylesheet that style an element, whatever its state, and the stylesheet's first rule, the
 * component's root. A variant class of a component, like a button's `.secondary`, styles the element its root class
 * does, so the element runs the transitions of both.
 */
const elementRules = (sheet: readonly StylesheetRule[], element: string) => {
  const own = Array.filter(sheet, (rule) => {
    return Array.some(selectorsOf(rule), (selector) => {
      return styledElement(selector) === element;
    });
  });

  return {
    own: Array.match(own, {
      onEmpty: () => {
        return Array.take(sheet, 1);
      },
      onNonEmpty: Function.identity,
    }),
    withRoot: Array.appendAll(own, Array.take(sheet, 1)),
  };
};

/**
 * Whether a property is `all`.
 */
const isAll: Predicate.Predicate<string> = (name) => {
  return name === 'all';
};

/**
 * Whether a name is the given property.
 */
const isProperty = (property: string): Predicate.Predicate<string> => {
  return (name) => {
    return name === property;
  };
};

/**
 * Whether a name is the shorthand of the given property, like `background` for `background-color`.
 */
const isShorthandOf = (property: string): Predicate.Predicate<string> => {
  return (name) => {
    return pipe(property, String.startsWith(`${name}-`));
  };
};

/**
 * Whether a transition eases a property: it names the property, its shorthand, like `background` for
 * `background-color`, or `all`.
 */
const isEased = (transitioned: readonly string[], property: string) => {
  return Array.some(transitioned, pipe(isAll, Predicate.or(isProperty(property)), Predicate.or(isShorthandOf(property))));
};

/**
 * Whether a property is one a state may change without drawing anything.
 */
const isUndrawn: Predicate.Predicate<string> = (property) => {
  return Array.contains(UNDRAWN, property);
};

/**
 * Whether a property is a custom property.
 */
const isCustomProperty: Predicate.Predicate<string> = String.startsWith('--');

/**
 * The properties the rules of an element transition.
 */
const transitionedBy = (rules: readonly StylesheetRule[]) => {
  return pipe(
    rules,
    Array.flatMap(declarationsOf),
    Array.filter((declaration) => {
      return declaration.property === 'transition';
    }),
    Array.flatMap((declaration) => {
      return pipe(
        declaration.value,
        String.split(','),
        Array.map((part) => {
          return pipe(part, String.trim, String.split(/\s+/u), Array.headNonEmpty);
        }),
      );
    }),
  );
};

/**
 * Whether a property is eased by the transitions of the rules.
 */
const isEasedIn = (rules: readonly StylesheetRule[]): Predicate.Predicate<string> => {
  return (property) => {
    return isEased(transitionedBy(rules), property);
  };
};

/**
 * The value of every custom property the stylesheets set, by name.
 */
const customProperties = (rules: readonly StylesheetRule[]) => {
  return pipe(
    rules,
    Array.flatMap(declarationsOf),
    Array.filterMap((declaration) => {
      return pipe(
        declaration,
        Filter.fromPredicate(({ property }) => {
          return pipe(property, String.startsWith('--'));
        }),
        Result.map(({ property, value }): readonly [string, string] => {
          return [property, value];
        }),
      );
    }),
    Record.fromEntries,
  );
};

/**
 * A value with every custom property it reads replaced by that property's value, as far as the stylesheets set it.
 */
const resolved = (properties: { readonly [key: string]: string }, value: string, depth = 0): string => {
  return pipe(
    value,
    String.match(VARIABLE_PATTERN),
    Option.filter(Function.constant(depth < 8)),
    Option.match({
      onNone: Function.constant(value),
      onSome: (match) => {
        const name = Option.getOrElse(Array.get(match, 1), Function.constant(''));
        const replacement = Option.getOrElse(Record.get(properties, name), Function.constant(''));

        return resolved(properties, pipe(value, String.replace(match[0], replacement)), depth + 1);
      },
    }),
  );
};

/**
 * Every declaration a state rule makes, with the element it styles and the rules that style that element.
 */
const stateDeclarations = Effect.map(stylesheetRules, (rules) => {
  const sheets = Array.groupBy(rules, (rule) => {
    return rule.path;
  });

  return Array.flatMap(Record.values(sheets), (sheet) => {
    return Array.flatMap(sheet, (rule) => {
      return pipe(
        selectorsOf(rule),
        Array.filter((selector) => {
          return STATE_PATTERN.test(selector);
        }),
        Array.flatMap((selector) => {
          const element = styledElement(selector);

          return Array.map(declarationsOf(rule), (declaration) => {
            return {
              declaration,
              element: elementRules(sheet, element),
              name: element,
              place: `${rule.path}: ${selector} { ${declaration.property} }`,
            };
          });
        }),
      );
    });
  });
});

layer(NodeServices.layer)('State motion of the stylesheets of @microeinhundert/studio-ui and the Site', (it) => {
  it.effect('finds the states of the stylesheets of every package to check', () => {
    return Effect.gen(function* () {
      const declarations = yield* stateDeclarations;

      assert.isAbove(declarations.length, 0);
    });
  });

  it.effect('eases every property a state changes, so nothing jumps while the rest eases', () => {
    return Effect.gen(function* () {
      const declarations = yield* stateDeclarations;

      const jumping = Array.filterMap(declarations, (state) => {
        return pipe(
          state,
          Filter.fromPredicate(({ declaration, element }) => {
            return pipe(isUndrawn, Predicate.or(isCustomProperty), Predicate.or(isEasedIn(element.withRoot)), Predicate.not)(declaration.property);
          }),
          Result.map(({ declaration, name, place }) => {
            return `${place} jumps: add "${declaration.property}" to the transition of the rule that styles ${name} (or of the stylesheet's root rule), since a modifier class such as .danger repeats the transition list of its base class`;
          }),
        );
      });

      assert.deepStrictEqual(jumping, []);
    });
  });

  it.effect('changes only the colour of a background that draws an image, since an image cannot ease', () => {
    return Effect.gen(function* () {
      const rules = yield* stylesheetRules;
      const declarations = yield* stateDeclarations;
      const properties = customProperties(rules);

      /**
       * Whether a state declaration changes a background that draws an image.
       */
      const swapsImage = ({ declaration, element }: (typeof declarations)[number]) => {
        const drawsImage = Array.some(Array.flatMap(element.own, declarationsOf), (base) => {
          return base.property === 'background' && pipe(resolved(properties, base.value), String.includes('gradient('));
        });

        return declaration.property === 'background' && drawsImage;
      };

      const swapped = Array.filterMap(declarations, (state) => {
        return pipe(
          state,
          Filter.fromPredicate(swapsImage),
          Result.map(({ place }) => {
            return place;
          }),
        );
      });

      assert.deepStrictEqual(swapped, []);
    });
  });
});
