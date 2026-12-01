import { assert, describe, it } from '@effect/vitest';

import { widgetHtml } from '#src/app/mcp/widget-html.ts';

describe('Widget HTML', () => {
  it('inlines the stylesheet and the module script around the element the widget mounts in', () => {
    const html = widgetHtml({
      script: 'globalThis.mounted = true;',
      stylesheet: '.card { color: red; }',
    });

    assert.include(html, '<style>.card { color: red; }</style>');
    assert.include(html, '<div id="app"></div><script type="module">globalThis.mounted = true;</script>');
  });

  it('writes the closing tags inside the inlined code so that they do not end its element', () => {
    const html = widgetHtml({
      script: 'const text = "</script><b>";',
      stylesheet: '/* </STYLE> */',
    });

    assert.include(html, String.raw`const text = "<\/script><b>";`);
    assert.include(html, String.raw`/* <\/STYLE> */`);
  });

  it('writes the openers of the double escaped script state inside the inlined script as escapes of their <', () => {
    const html = widgetHtml({
      script: 'const text = "<!-- <SCRIPT>";',
      stylesheet: '',
    });

    assert.include(html, String.raw`const text = "\x3C!-- \x3CSCRIPT>";`);
  });

  it('leaves the stylesheet as it is where it holds a comment opener', () => {
    const html = widgetHtml({
      script: '',
      stylesheet: '<!-- .card { color: red; }',
    });

    assert.include(html, '<style><!-- .card { color: red; }</style>');
  });
});
