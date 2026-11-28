import { ruleTester } from '#src/rule-tester.ts';
import { noChangedAfterLoaded } from '#src/rules/no-changed-after-loaded.ts';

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
  ],
  valid: [
    "story.loaded('note', note).send(NoteMessage.ClickedSave()).expectNone();",
    "story.send(NoteMessage.ChangedNote()).loaded('note', note);",
    "story.loaded('note', note).expectNone().send(NoteMessage.ChangedNote());",
    'story.send(NoteMessage.ChangedNote());',
    "story.loaded('note', note).send(message);",
  ],
});
