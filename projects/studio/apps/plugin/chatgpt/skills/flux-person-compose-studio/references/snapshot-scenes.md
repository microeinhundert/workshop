# Snapshots as the scene

Use a snapshot for the scene only. Keep the person photo.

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

## Which scene?

- ID in the message → Attach directly.
- Named favorite or collection → Match against `snapshot_saved`. Attach a unique match. Otherwise offer candidates, respecting any omissions the tool reports.
- No scene photo → Offer search. With a place description use `snapshot_search` and deduplicate by `originKey`.
- User choosing → Show `snapshot_preview` before asking. Add place and licence where missing. Use `snapshot_inspect` only for requested visual judgment.
- Chosen → Use `compose_attach_snapshot`. Check the returned scene provenance against the ID. On refusal report the reason and keep the draft. Without the card give the returned creator, licence, source and share-alike terms. Never present the composite as evidence of a real event.
