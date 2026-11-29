import { noDomOutsidePrimitives } from '#src/app/lint/no-dom-outside-primitives.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a read of the given DOM global.
 */
const globalError = (name: string) => {
  return {
    data: {
      name,
    },
    messageId: 'domGlobal',
  };
};

/**
 * The diagnostic of a call of a DOM method.
 */
const METHOD_ERROR = {
  messageId: 'domMethod',
};

ruleTester.run('studio/no-dom-outside-primitives', noDomOutsidePrimitives, {
  invalid: [
    {
      code: 'const { document } = globalThis;',
      errors: [globalError('document')],
      name: 'a global destructured from a global owner',
    },
    {
      code: 'const title = globalThis.document.title;',
      errors: [globalError('document')],
      name: 'a global read from a global owner',
    },
    {
      code: "const app = document.querySelector('#app');",
      errors: [globalError('document'), METHOD_ERROR],
    },
    {
      code: "window.addEventListener('pagehide', leave);",
      errors: [globalError('window'), METHOD_ERROR],
    },
    {
      code: "const reduced = matchMedia('(prefers-reduced-motion: reduce)');",
      errors: [globalError('matchMedia')],
    },
    {
      code: 'const observer = new ResizeObserver(measure);',
      errors: [globalError('ResizeObserver')],
    },
    {
      code: 'const box = element.getBoundingClientRect();',
      errors: [METHOD_ERROR],
    },
    {
      code: 'element.animate(frames, timing);',
      errors: [METHOD_ERROR],
    },
  ],
  valid: [
    'const document = parse(text);\nconst name = document.schema;',
    'const wait = (window) => window.deadline;',
    'const fields = { document: text, window: range };',
    'const shown = page.window;',
    "const button = HtmlLocator.role('button');",
    'element.focus();',
    'interface BrowserEntries { readonly document: string; }',
    'class Frame { window = 1; }',
  ],
});
