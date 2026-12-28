import { searchSuite } from '@microeinhundert/docs/testing';

// The shell's check of the search, with words of the concept that a guide explains.
searchSuite({
  leadsTo: 'docs/baseline',
  result: 'The baseline',
  words: 'stale entry',
});
