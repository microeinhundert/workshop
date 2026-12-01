import { assert, describe, it } from '@effect/vitest';

import { widgetHtml } from '#src/app/mcp/widget-html.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';

describe('Widget HTML', () => {
  it('inlines the stylesheet and the module script around the element the widget mounts in', () => {
    const html = widgetHtml(
      {
        script: 'globalThis.mounted = true;',
        stylesheet: '.card { color: red; }',
      },
      STUDIO_ORIGIN,
    );

    assert.include(html, '<style>.card { color: red; }</style>');
    assert.include(html, '<div id="app"></div><script type="module">globalThis.mounted = true;</script>');
  });

  it('writes the origin the widget opens links on as a meta element', () => {
    const html = widgetHtml(
      {
        script: '',
        stylesheet: '',
      },
      'https://studio.example.org',
    );

    assert.include(html, '<meta content="https://studio.example.org" name="studio-origin" />');
  });

  it('escapes the characters of the origin that would end its attribute', () => {
    const html = widgetHtml(
      {
        script: '',
        stylesheet: '',
      },
      'https://a"><script>&.example',
    );

    assert.include(html, '<meta content="https://a&quot;&gt;&lt;script&gt;&amp;.example" name="studio-origin" />');
  });

  it('writes the closing tags inside the inlined code so that they do not end its element', () => {
    const html = widgetHtml(
      {
        script: 'const text = "</script><b>";',
        stylesheet: '/* </STYLE> */',
      },
      STUDIO_ORIGIN,
    );

    assert.include(html, String.raw`const text = "<\/script><b>";`);
    assert.include(html, String.raw`/* <\/STYLE> */`);
  });

  it('writes the openers of the double escaped script state inside the inlined script as escapes of their <', () => {
    const html = widgetHtml(
      {
        script: 'const text = "<!-- <SCRIPT>";',
        stylesheet: '',
      },
      STUDIO_ORIGIN,
    );

    assert.include(html, String.raw`const text = "\x3C!-- \x3CSCRIPT>";`);
  });

  it('leaves the stylesheet as it is where it holds a comment opener', () => {
    const html = widgetHtml(
      {
        script: '',
        stylesheet: '<!-- .card { color: red; }',
      },
      STUDIO_ORIGIN,
    );

    assert.include(html, '<style><!-- .card { color: red; }</style>');
  });
});
