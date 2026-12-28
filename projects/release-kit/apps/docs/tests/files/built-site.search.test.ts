import { searchSuite } from '@microeinhundert/docs/testing';

// The shell's check of the search, with words of a guide's title.
searchSuite({
  leadsTo: 'docs/operate/deploy-and-roll-back',
  result: 'Deploy and roll back',
  words: 'roll back',
});
