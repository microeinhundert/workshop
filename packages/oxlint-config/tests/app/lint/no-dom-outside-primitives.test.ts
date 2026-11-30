import { Array } from 'effect';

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
      code: "designSignal.addEventListener('change', redraw);",
      errors: [METHOD_ERROR],
      name: 'a receiver named for a signal that is no abort signal',
    },
    {
      code: "const designSignal = createSignal();\ndesignSignal.removeEventListener('change', redraw);",
      errors: [METHOD_ERROR],
      name: 'a const that holds no abort signal',
    },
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
    ...Array.map(['location', 'history', 'innerWidth', 'visualViewport', 'requestIdleCallback', 'customElements', 'PerformanceObserver'], (name) => {
      return {
        code: `const read = ${name};`,
        errors: [globalError(name)],
        name: `the global ${name}`,
      };
    }),
    {
      code: 'const path = globalThis.location.pathname;',
      errors: [globalError('location')],
      name: 'a newer global read from a global owner',
    },
    {
      code: 'const clipboard = navigator.clipboard;',
      errors: [globalError('navigator')],
      name: 'a navigator member a Worker does not have',
    },
    ...Array.map(["element.closest('form')", "element.dispatchEvent(new Event('change'))", "element.setAttribute('hidden', '')", 'list.appendChild(item)', 'element.focus()'], (code) => {
      return {
        code: `${code};`,
        errors: [METHOD_ERROR],
      };
    }),
    {
      code: "element.innerHTML = '';",
      errors: [METHOD_ERROR],
      name: 'a write of a DOM property',
    },
    {
      code: "element.classList.add('open');",
      errors: [METHOD_ERROR],
      name: 'a read of a DOM property',
    },
    {
      code: "element.addEventListener('click', open);",
      errors: [METHOD_ERROR],
      name: 'a listener of an element',
    },
    {
      code: "import { HtmlCommand } from 'other';\nHtmlCommand.focus(ref, onFocus);",
      errors: [METHOD_ERROR],
      name: 'an HtmlCommand of another package',
    },
    {
      code: "import { HtmlCommand } from '@effect/ui/html';\nHtmlCommand.scrollIntoView(ref, onScroll);\nelement.scrollIntoView();",
      errors: [METHOD_ERROR],
      name: 'scrollIntoView of an element beside the command',
    },
  ],
  valid: [
    "import { HtmlCommand } from '@effect/ui/html';\nconst command = HtmlCommand.focus(ref, onFocus, { preventScroll: true });",
    "import { HtmlCommand } from '@effect/ui/html';\nconst command = HtmlCommand.scrollIntoView(ref, onScroll);",
    "import { HtmlCommand as Focus } from '@effect/ui/html';\nconst command = Focus.focus(ref, onFocus);",
    "import * as HtmlCommand from '@effect/ui/html/HtmlCommand';\nconst command = HtmlCommand.focus(ref, onFocus);",
    'const document = parse(text);\nconst name = document.schema;',
    'const wait = (window) => window.deadline;',
    'const fields = { document: text, window: range };',
    'const shown = page.window;',
    "const button = HtmlLocator.role('button');",
    "signal.addEventListener('abort', stop);",
    "request.signal.removeEventListener('abort', stop);",
    "const abortSignal = controller.signal;\nabortSignal.addEventListener('abort', stop);",
    "const timeout = AbortSignal.timeout(100);\ntimeout.addEventListener('abort', stop);",
    "const wait = (abortSignal: AbortSignal) => { abortSignal.addEventListener('abort', stop); };",
    'const agent = navigator.userAgent;',
    'const agent = globalThis.navigator.userAgent;',
    'const cores = navigator.hardwareConcurrency;',
    'const location = route.location;\nconst path = location.pathname;',
    'interface BrowserEntries { readonly document: string; }',
    'class Frame { window = 1; }',
  ],
});
