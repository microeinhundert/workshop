import { searchSuite } from '@microeinhundert/docs/testing';

// The shell's check of the search, with the words of a command, whose section of the reference it leads to.
searchSuite({
  leadsTo: 'docs/reference/cli#harness-kit-settings-sync',
  result: 'harness-kit settings sync',
  words: 'settings sync',
});
