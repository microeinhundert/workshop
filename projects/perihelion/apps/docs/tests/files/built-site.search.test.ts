import { searchSuite } from '@microeinhundert/docs/testing';

// The shell's check of the search, with a word that the guide to the moving heads explains and its title does not have.
searchSuite({
  leadsTo: 'docs/lights/heads',
  result: 'Program the moving heads',
  words: 'strobe',
});
