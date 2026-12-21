import { Array, String } from 'effect';

/**
 * The two languages share the order of the locks and the default selection.
 */
const english = {
  copied: 'Copied. Paste into ChatGPT with your photos.',
  copy: 'Copy brief',
  details: 'Ask Dayroll in chat to create, inspect or delete a profile and set a credit limit. For a temporary shoot, say “Don’t save this”. FLUX stores uploads and results in its own Library. Manage those files separately in Studio.',
  direction: 'Creative direction',
  example: 'A relaxed dinner with friends. Keep the flash and find a navy jacket.',
  intro: 'Copy your brief into ChatGPT with Dayroll and FLUX enabled. Attach the scene and a portrait, or use a saved profile.',
  keep: 'Keep unchanged',
  locks: ['Identity', 'Hair', 'Outfit', 'Pose', 'Expression', 'Background', 'Framing', 'Lighting'],
  modes: ['Show me the plan', 'Surprise me', 'Direct it myself'],
  notes: 'Notes for the photographer',
  open: 'Open original',
  privacy: 'Profiles, privacy and spending',
  private: 'Nothing is uploaded here.',
  retry: 'Please continue in chat.',
  title: 'Plan your next photo',
};

/**
 * German wording for both the form and the brief sent to chat.
 */
const german = {
  copied: 'Kopiert. Mit deinen Fotos in ChatGPT einfügen.',
  copy: 'Entwurf kopieren',
  details: 'Bitte Dayroll im Chat, ein Profil anzulegen, zu prüfen oder zu löschen und ein Kreditlimit zu setzen. Für eine temporäre Aufnahme sage „Nicht speichern“. FLUX speichert Uploads und Ergebnisse separat in der Studio-Bibliothek.',
  direction: 'Regie',
  example: 'Abendessen mit Freunden. Blitz beibehalten und eine dunkelblaue Jacke finden.',
  intro: 'Kopiere den Entwurf in ChatGPT mit Dayroll und FLUX. Füge Szene und Porträt hinzu oder nutze dein Profil.',
  keep: 'Unverändert lassen',
  locks: ['Identität', 'Haare', 'Outfit', 'Pose', 'Ausdruck', 'Hintergrund', 'Bildausschnitt', 'Licht'],
  modes: ['Plan zeigen', 'Überrasch mich', 'Selbst bestimmen'],
  notes: 'Hinweise fürs Foto',
  open: 'Original öffnen',
  privacy: 'Profile, Datenschutz und Kosten',
  private: 'Hier wird nichts hochgeladen.',
  retry: 'Bitte im Chat fortfahren.',
  title: 'Dein nächstes Foto',
};

/**
 * Use English for unsupported locales.
 */
export const wording = (language: string) => {
  if (String.startsWith(language, 'de')) {
    return german;
  }

  return english;
};

/**
 * The editable portion of the photographer’s instructions.
 */
interface Brief {
  readonly locks: readonly string[];
  readonly mode: string;
  readonly notes: string;
}

/**
 * The brief can be copied without giving the Site access to the photographs.
 */
export const brief = (keep: string, model: Brief) => {
  return Array.join(Array.filter(['Dayroll', model.mode, Array.isReadonlyArrayNonEmpty(model.locks) ? `${keep} — ${Array.join(model.locks, ', ')}` : '', model.notes], String.isNonEmpty), '\n');
};
