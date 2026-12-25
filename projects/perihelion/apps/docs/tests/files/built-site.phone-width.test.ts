import { phoneWidthSuite } from '@microeinhundert/docs/testing';

// The shell's check of every page of this project's built sub-site (`dist/pages`) at phone widths, in a test file of
// its own so that it runs beside the other browser suites and CI's shards can spread them.
phoneWidthSuite();
