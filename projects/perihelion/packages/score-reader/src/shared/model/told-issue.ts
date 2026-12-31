import { LookupTable } from '@microeinhundert/effect-kit';
import { NO_SUCH_FIELD } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Function, Match, Number, Predicate, SchemaIssue } from 'effect';

/**
 * How much of what a Schema refuses is told.
 */
export type Telling = 'every' | 'first';

/**
 * How many of the issues beside each other are told.
 */
const MOST_BESIDE = LookupTable.make<Telling, number>({
  every: Infinity,
  first: 1,
});

/**
 * The refusals of an issue, where a field that a form does not have reads the same whether the form names it or not.
 */
const formatIssues = SchemaIssue.makeFormatterStandardSchemaV1({
  leafHook: (issue) => {
    return Match.value(issue).pipe(Match.tag('UnexpectedKey', Function.constant(NO_SUCH_FIELD)), Match.orElse(SchemaIssue.defaultLeafHook));
  },
});

/**
 * Some fields of a value.
 */
type Fields = readonly PropertyKey[];

/**
 * The fields that every form lacks, of those that each does.
 */
const lackedByAll = (lacked: readonly Fields[]) => {
  return Array.reduce(lacked, Array.flatten(lacked), (common, fields) => {
    return Array.intersection(common, fields);
  });
};

/**
 * The fields of a value that a form of a choice lacks. One that is a choice itself lacks what all its forms do.
 */
const lackedFields = (form: SchemaIssue.Issue): Fields => {
  return Match.value(form).pipe(
    Match.tag('AnyOf', ({ issues }) => {
      return lackedByAll(Array.map(issues, lackedFields));
    }),
    Match.tag('Encoding', ({ issue }) => {
      return lackedFields(issue);
    }),
    Match.orElse((other) => {
      const { issues } = formatIssues(other);

      return Array.flatMap(issues, ({ message, path = [] }) => {
        if (message !== NO_SUCH_FIELD || path.length !== 1) {
          return [];
        }

        return Array.filter(path, Predicate.isPropertyKey);
      });
    }),
  );
};

/**
 * Why the forms of a choice refuse a value, without those that the file does not mean: they lack a
 * field that another form has, and would refuse what is right. If the value has fields of several
 * forms, it means none, and each says so. A form alone is not read, for it may refuse a long list.
 */
const meantForms = (forms: readonly SchemaIssue.Issue[]) => {
  if (!Predicate.isTupleOfAtLeast(forms, 2)) {
    return forms;
  }

  const lacked = Array.map(forms, lackedFields);
  const common = lackedByAll(lacked);

  const meant = Array.flatMap(Array.zip(forms, lacked), ([form, fields]) => {
    if (Array.isReadonlyArrayNonEmpty(Array.difference(fields, common))) {
      return [];
    }

    return [form];
  });

  if (Array.isReadonlyArrayEmpty(meant)) {
    return forms;
  }

  return meant;
};

/**
 * What is told of an issue. One check may refuse a hundred thousand fields of a long
 * file at once, so where the first is told alone, the others go before they are read.
 */
export const toldIssue = (issue: SchemaIssue.Issue, telling: Telling): SchemaIssue.Issue => {
  const most = MOST_BESIDE.get(telling);

  /**
   * What is told of an issue within this one.
   */
  const told = (inner: SchemaIssue.Issue) => {
    return toldIssue(inner, telling);
  };

  return Match.value(issue).pipe(
    Match.tag('AnyOf', ({ ast, issues }) => {
      return new SchemaIssue.AnyOf(ast, Array.map(Array.take(meantForms(issues), most), told));
    }),
    Match.tag('Composite', ({ ast, issues: [first, ...others] }) => {
      return new SchemaIssue.Composite(ast, [told(first), ...Array.map(Array.take(others, Number.decrement(most)), told)]);
    }),
    Match.tag('Encoding', ({ ast, issue: inner }) => {
      return new SchemaIssue.Encoding(ast, told(inner));
    }),
    Match.tag('Filter', ({ filter, issue: inner }) => {
      return new SchemaIssue.Filter(filter, told(inner));
    }),
    Match.tag('Pointer', ({ issue: inner, path }) => {
      return new SchemaIssue.Pointer(path, told(inner));
    }),
    Match.tag('Forbidden', 'InvalidType', 'InvalidValue', 'MissingKey', 'OneOf', 'UnexpectedKey', (leaf) => {
      return leaf;
    }),
    Match.exhaustive,
  );
};
