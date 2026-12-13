# One final frame

Write one concise paragraph in this order for every new image and revision. Omit inapplicable details.

1. **Scene and identity** — Name the medium and scene tag, add or replace, exact placement or target, and identity tag. Use the current map’s `<ref_image_N>` tags.
2. **Pose and expression** — Specify orientation, support, contact, gaze and expression.
3. **Appearance** — Describe the selected clothes, accessories, hair route and endpoints. Tie optional tags to their specific contributions. Quote requested visible text exactly and place it.
4. **Integration** — Match perspective, scale, light, focus, shadows and occlusion. For photos preserve natural skin and hair texture at the visible scale.
5. **Preservation** — State what stays unchanged in the scene and framing.

Use observable details only. Keep coordinates, quality slogans and API settings out of the caption. Pair it with the [measured layout](bounding-box-edits.md).

Write every sentence of the caption, and every box `desc`, to the [FLUX 3 prompting rules](flux3-prompting-rules.md): an [edit record](flux3-prompting-rules.md#the-edit-record) of the scene image, whose preservation sentence names the scene's major elements, in [affirmative wording](flux3-prompting-rules.md#affirmative-wording-never-negative-prompts). Run its [optimization pass](flux3-prompting-rules.md#optimization-pass) on the caption and each `desc` before every save.

Save output resolution separately. Default to `2k` for new images. Inherit the selected version’s setting for edits unless overridden. Video tiers fix a 16:9 frame. Ask about unsupported exact sizes instead of silently substituting. A resolution-only render keeps the complete caption and layout.
