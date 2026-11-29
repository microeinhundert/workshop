import { preferPredicateType } from '#src/app/lint/prefer-predicate-type.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rejected case and the type its diagnostic names.
 */
const rejected = (code: string, type: string) => {
  return {
    code,
    errors: [
      {
        data: {
          type,
        },
        messageId: 'usePredicateType',
      },
    ],
  };
};

ruleTester.run('studio/prefer-predicate-type', preferPredicateType, {
  invalid: [
    rejected('type Check = (value: string) => boolean;', 'Predicate.Predicate<string>'),
    rejected('interface Holder { readonly check: (value: Foo | Bar) => boolean }', 'Predicate.Predicate<Foo | Bar>'),
    rejected('const check: (value: number) => boolean = isEven;', 'Predicate.Predicate<number>'),
    rejected('type Guard = (value: unknown) => value is Foo;', 'Predicate.Refinement<unknown, Foo>'),
    rejected('function find(isMatch: (item: Item) => boolean) { return isMatch; }', 'Predicate.Predicate<Item>'),
  ],
  valid: [
    'type Check = (value: string, index: number) => boolean;',
    'type Check = (value?: string) => boolean;',
    'type Check = (...values: string[]) => boolean;',
    'type Check = <A>(value: A) => boolean;',
    'type Check = (value: string) => string;',
    'type Check = () => boolean;',
    'type Assert = (value: unknown) => asserts value is Foo;',
    'type Check = Predicate.Predicate<string>;',
    'interface Holder { check(value: string): boolean }',
    'const check = (value: string): boolean => value.length > 0;',
  ],
});
