# Measure the layout

Measure sources on their own previews and targets on the original scene. Normalize vertical edges by preview height and horizontal edges by preview width, multiply by 1000 and round. Clip to the frame. Use the tool’s box schema.

- **Add** → Use `person_1` with null source and a measured target. No removal row.
- **Replace** → Use the same row plus the tight scene face box. If the face is obscured or measures under 1% of the scene after rechecking, stop. Offer another visible target, insertion, a different scene or a hold. Never pad or reframe to pass validation.
- **Transfer a visible feature** → Measure its source on the mapped reference. For invented or cropped continuations use null source. For removal use null target.
- **Changed hair silhouette** → Add `hair_1` where needed. Keep the full person layout even for hair-only changes. Describe front/back relationships in prose.

Mention each row as `<person_1>`, `<hair_1>` or its actual tag in the caption. Write each row's `desc` to the [description rules](flux3-prompting-rules.md#box-tokens-and-descriptions): one or two affirmative sentences on the element's appearance, naming its source image tag and agreeing with the caption. Box only edits. Check unique IDs, face containment, scale, contact points and endpoints against the caption. If a box hides a protected object, adjust within the chosen placement or flag the conflict before submitting.
