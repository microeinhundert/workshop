import { LookupTable } from '@microeinhundert/effect-kit';
import { type Option, pipe, String } from 'effect';

/**
 * Names the voice reads wrong as they are written, each in small letters and without accents ({@link knownSpokenForm}),
 * and what it reads right in their place. It grows with use: a name belongs here once somebody has heard it said wrong.
 */
const SPOKEN_FORMS = LookupTable.make({
  '2pac': 'Tupac',
  $uicideboy$: 'Suicide Boys',
  'a$ap rocky': 'Ay-sap Rocky',
  bjork: 'Bee-york',
  'blink-182': 'Blink one eighty-two',
  chvrches: 'Churches',
  deadmau5: 'dead mouse',
  'florence + the machine': 'Florence and the Machine',
  kygo: 'Kai-go',
  maneskin: 'Mawna skin',
  mø: 'Muh',
  royksopp: 'Roik-sop',
  tiesto: 'Tee-esto',
  'will.i.am': 'Will I am',
});

/**
 * What the voice reads in place of a name, none where the name is not known to go wrong. Its case and its accents make
 * no difference, since people leave both out; a letter of its own, as `ø` is, does.
 */
export const knownSpokenForm = (name: string): Option.Option<string> => {
  const key = pipe(name, String.normalize('NFD'), String.replaceAll(/\p{M}/gu, ''), String.toLowerCase, String.trim);

  return SPOKEN_FORMS.lookup(key);
};
