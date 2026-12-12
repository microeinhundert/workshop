import { docsSourceSuite } from '#tests/suites/docs-source-suite.ts';
import { pageMarkdownSuite } from '#tests/suites/page-markdown-suite.ts';

// The shell's generic checks of a contribution, run against the fixture: it has the two tabs of a contribution, the
// guides and the API reference with one generated-style page, and exactly three pages, so a site of exactly
// `minimumPages` pages passes (the option means at least).
docsSourceSuite(['/docs', '/docs/guides/first-steps', '/docs/reference/cli']);

pageMarkdownSuite(3);
