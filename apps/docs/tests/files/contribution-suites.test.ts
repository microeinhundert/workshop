import { docsSourceSuite } from '#tests/suites/docs-source-suite.ts';
import { pageMarkdownSuite } from '#tests/suites/page-markdown-suite.ts';
import { sharedGuidesSuite } from '#tests/suites/shared-guides-suite.ts';

// The shell's generic checks of a contribution, run against the fixture: it has the two tabs of a
// contribution, the guides with the pages every project's have and the API reference with one generated-style
// page, and exactly seven pages, so a site of exactly `minimumPages` pages passes (the option means at least).
docsSourceSuite(['/docs', '/docs/guides/first-steps', '/docs/reference/cli']);

sharedGuidesSuite();

pageMarkdownSuite(7);
