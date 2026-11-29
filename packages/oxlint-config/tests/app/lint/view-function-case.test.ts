import { viewFunctionCase } from '#src/app/lint/view-function-case.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a view function named in camelCase.
 */
const CASE_ERROR = {
  messageId: 'camelCaseView',
};

ruleTester.run('studio/view-function-case', viewFunctionCase, {
  invalid: [
    {
      code: 'const cardTop = (h, view) => { return h.div.class(styles.top).children(view.title); };',
      errors: [
        {
          data: {
            name: 'cardTop',
            suggestion: 'CardTop',
          },
          messageId: 'camelCaseView',
        },
      ],
    },
    {
      code: "export const field = <Msg>(h: Html.H<Msg>, label: string) => Label(h, label).children(h.input.attr('name', label));",
      errors: [CASE_ERROR],
    },
    {
      code: 'function spinner(h) { if (busy) { return Spinner(h); } return h.span; }',
      errors: [CASE_ERROR],
    },
    {
      code: 'const spinner = (h) => { return busy ? Spinner(h) : h.span; };',
      errors: [CASE_ERROR],
      name: 'a conditional view return',
    },
    {
      code: 'const spinner = <Msg>(h: Html.H<Msg>) => { return Spinner(h) as Html.Html<Msg>; };',
      errors: [CASE_ERROR],
      name: 'an `as`-wrapped view return',
    },
    {
      code: 'const spinner = <Msg>(h: Html.H<Msg>) => h.span satisfies Html.Html<Msg>;',
      errors: [CASE_ERROR],
      name: 'a `satisfies`-wrapped view body',
    },
  ],
  valid: [
    'const CardTop = (h, view) => { return h.div.class(styles.top); };',
    'const submittingSpinner = (h, progress) => { if (!busy) { return []; } return [Spinner(h)]; };',
    'const libraryPageIn = (h) => { return (library) => { return LibraryPage(h, library); }; };',
    'const label = (view) => { return h.span; };',
    'const describe = (h) => { return format(h); };',
    'const backOf = (h, back) => { if (back === undefined) { return []; } return [PageHeaderBack(h, back)]; };',
    'const spinnerOf = (h) => { return busy ? [Spinner(h)] : []; };',
    'const spinnerOf = (h) => { return busy ? Spinner(h) : undefined; };',
  ],
});
