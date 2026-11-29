import { noChangedAfterLoaded } from '#src/app/lint/no-changed-after-loaded.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a `Changed…` message sent after `loaded(…)`.
 */
const CHANGED_ERROR = {
  messageId: 'changedAfterLoaded',
};

ruleTester.run('studio/no-changed-after-loaded', noChangedAfterLoaded, {
  invalid: [
    {
      code: "story.loaded('note', note).send(NoteMessage.ChangedNote()).expectNone();",
      errors: [CHANGED_ERROR],
    },
    {
      code: "story.init().loaded('images', IMAGES).send(PageMessage.ChangedImages({ count: 2 }));",
      errors: [CHANGED_ERROR],
    },
    {
      code: "import { ChangedNote } from './note-message.ts'; story.loaded('note', note).send(ChangedNote());",
      errors: [CHANGED_ERROR],
      name: 'a message constructor imported on its own',
    },
    {
      code: "import { ChangedNote as noteChanged } from './note-message.ts'; story.loaded('note', note).send(noteChanged());",
      errors: [CHANGED_ERROR],
      name: 'an aliased import',
    },
  ],
  valid: [
    "story.loaded('note', note).send(NoteMessage.ClickedSave()).expectNone();",
    "story.send(NoteMessage.ChangedNote()).loaded('note', note);",
    "story.loaded('note', note).expectNone().send(NoteMessage.ChangedNote());",
    'story.send(NoteMessage.ChangedNote());',
    "story.loaded('note', note).send(message);",
    "const ChangedNote = () => note; story.loaded('note', note).send(ChangedNote());",
    "import { ClickedSave as ChangedX } from './note-message.ts'; story.loaded('note', note).send(ChangedX());",
    "import { ClickedSave } from './note-message.ts'; story.loaded('note', note).send(ClickedSave());",
  ],
});
