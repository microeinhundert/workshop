import { assert, describe, it } from '@effect/vitest';
import { Array, HashMap, pipe, Record, String } from 'effect';

import { brokenLinks } from '#src/features/kinds/model/archive-links.ts';

/**
 * The targets of an archive's links by their paths.
 */
type LinkTargets = { readonly [Path in string]: string };

/**
 * The faults of an archive's links, given by path and target: `widgets`
 * and `gears` are packed from one folder, `docs` from another.
 */
const faultsOf = (links: LinkTargets) => {
  const broken = brokenLinks({
    folders: HashMap.make(['widgets', '/work/dist'], ['gears', '/work/dist'], ['docs', '/work']),
    links: Array.map(Record.toEntries(links), ([at, target]) => {
      return {
        at: String.split(at, '/'),
        leads: false,
        target,
      };
    }),
    places: [],
  });

  return Array.map(broken, ({ fault, link }) => {
    return `${pipe(link.at, Array.join('/'))}: ${fault}`;
  });
};

describe('Links of an archive', () => {
  it.each<{
    readonly links: LinkTargets;
    readonly title: string;
  }>([
    {
      links: {
        'widgets/lib/current': './1/',
        'widgets/main': 'lib//current/main',
      },
      title: 'links inside their entry, one through another',
    },
    {
      links: {
        'widgets/lib/gears': '../../gears/lib',
      },
      title: 'a link to an entry packed from the same folder',
    },
    {
      links: {
        gears: 'widgets',
      },
      title: 'an entry that is a link to another',
    },
    {
      links: {
        'widgets/missing': 'lib/not/there',
      },
      title: 'a dangling link inside its entry',
    },
    {
      links: {
        'widgets/one': 'two',
        'widgets/two': 'one',
      },
      title: 'links that go round in circles',
    },
    {
      links: {
        'widgets/lib/one': pipe('../lib/', String.repeat(500), String.concat('one')),
      },
      title: 'a link that goes round in circles through many names',
    },
  ])('takes $title', ({ links }) => {
    assert.deepStrictEqual(faultsOf(links), []);
  });

  it.each<{
    readonly expected: readonly string[];
    readonly links: LinkTargets;
    readonly title: string;
  }>([
    {
      expected: ['widgets/hosts: absolute'],
      links: {
        'widgets/hosts': '/etc/hosts',
        'widgets/same': 'hosts',
      },
      title: 'an absolute link once, not the links through it',
    },
    {
      expected: ['widgets/lib/top: outside', 'widgets/up: outside'],
      links: {
        'widgets/lib/top': '../..',
        'widgets/up': '../../dist/widgets/lib',
      },
      title: 'links above the top, and to the top itself',
    },
    {
      expected: ['widgets/out: outside'],
      links: {
        'widgets/deep/er/top': '../..',
        'widgets/out': 'deep/er/top/../missing',
      },
      title: 'a link that climbs out through another',
    },
    {
      expected: ['docs/widgets: elsewhere', 'widgets/docs: elsewhere'],
      links: {
        'docs/widgets': '../widgets',
        'widgets/docs': '../docs/a',
      },
      title: 'links between entries packed from different folders',
    },
  ])('finds $title', ({ expected, links }) => {
    assert.deepStrictEqual(faultsOf(links), expected);
  });
});
