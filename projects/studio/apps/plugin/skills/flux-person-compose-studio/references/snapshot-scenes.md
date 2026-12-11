# Snapshots as the scene

A snapshot is a provider photograph of a real place, found in the Studio's Snapshot Finder. It fills the scene role in place of an uploaded photo; the person photo still follows ([attachments](draft-rules.md#attachments)).

## Snapshot IDs

A snapshot ID is `<provider>:<id>`, in exactly one of three forms:

| Provider  | Form                         | Example                                          |
| --------- | ---------------------------- | ------------------------------------------------ |
| Commons   | `commons:<digits>`           | `commons:128734512`                              |
| Flickr    | `flickr:<digits>`            | `flickr:53012345678`                             |
| Openverse | `openverse:<lowercase uuid>` | `openverse:9070e62d-f73b-41f9-b7aa-28f35a5ee13c` |

`<digits>` starts with 1–9 (Flickr: at most 20 digits). The UUID is lowercase hexadecimal in the 8-4-4-4-12 grouping. The provider is lowercase.

A message that contains such an ID is a snapshot scene request, whether the ID stands alone or sits inside a sentence. Take the ID as the token, ignoring surrounding words, spaces and punctuation:

| Message                                   | Reading                                                           |
| ----------------------------------------- | ----------------------------------------------------------------- |
| `commons:128734512`                       | Scene `commons:128734512`.                                        |
| `use commons:128734512 as the scene.`     | Scene `commons:128734512`; the final full stop is not part of it. |
| `try (flickr:53012345678) for me`         | Scene `flickr:53012345678`.                                       |
| `commons:0`, `commons:12ab`, `unsplash:5` | No snapshot ID: ask what the text is meant to be.                 |

## Attach

An attach is three tool calls at most, and none of them reads pixels:

1. Recover or create the draft ([run loop](../SKILL.md#run-loop) step 1): a chat without a draft gets compose_create first.
2. compose_attach_snapshot({draftId, snapshotId}) with the ID as the user wrote it, or as snapshot_saved or snapshot_search listed it. The tool checks rights and fetches the file; a typed refusal is reported with its reason ([failures](context-and-recovery.md#failures)) and the scene stays needed.
3. Verify from the draft the attach returned: its `scene` names this snapshot ID in `provenance`. That draft is the verification; do not call compose_read or snapshot_inspect for it. The scene's pixels come with the one read after the person photo is saved ([attachments](draft-rules.md#attachments)).
4. The attach's draft card takes the person photo: point to it ([chat cards](rich-chat-ui.md#chat-cards)).

The step ends when the draft's scene is saved and the person photo is asked for.

## A saved snapshot the user names

"Use the beer garden from my favorites", "the second one of my collection Summer" or "that photo I saved yesterday" names one saved snapshot. Read snapshot_saved once and match the user's words against the titles, places, collection names and order it lists:

- Exactly one match: [attach](#attach) it at once. Do not preview, inspect or ask to confirm first; say which snapshot was attached, with its title and snapshot ID, so a wrong match is seen and replaced by another attach.
- Several matches, or none: show the closest ones as [candidates](#candidates) and ask which one.
- A snapshot a note of snapshot_saved says was left out (a list limit, or the saved licence mode): say so with the note; do not search for a substitute unasked.

## Favorites

"Use one of my favorites" (or collections), without naming one, reads snapshot_saved and offers what it returns, favorites and collections apart, as [candidates](#candidates). The user's pick is attached as above.

## No scene photo

When the user has no scene photo, offer a snapshot search instead of an upload. On a yes, or when they already described the place: call snapshot_search with their words and filters and show the results that best fit as [candidates](#candidates). A further page continues with the returned nextCursor only when the user asks for more. Results that share an originKey are one photograph listed by several providers, possibly on different pages: show it once.

## Candidates

Before asking the user to pick, call snapshot_preview with the candidates' snapshot IDs (up to 12, in the order you list them): its card shows the user each thumbnail with its title and snapshot ID ([chat cards](rich-chat-ui.md#chat-cards)). Never ask the user to choose from titles alone. A candidate it answers with shown false has no thumbnail; say so with its note. The thumbnails reach the user only.

Beside the card, add what it lacks, each candidate's place and licence class against its title; the user picks one by typing or speaking its title or ID ([choices](choice-ui.md)).

snapshot_inspect is optional and only for a judgement the user asks you for ("which of these has room for a person?", "pick the best one for me"): call it once, on at most 4 of the candidates, and its previews arrive as [images of the tool result](image-inspection.md). Never call it for a snapshot the user already chose, and never before an attach.

## Licence and claims

The draft card of an attached snapshot shows its credit, source page and share-alike note; without a card, say its licence and attribution in chat as the draft returns them (creator, licence, source page). A snapshot is a provider photograph, never a verified camera original, and a composite made from it never documents a real event: say neither, and correct the user's own wording if it does.
