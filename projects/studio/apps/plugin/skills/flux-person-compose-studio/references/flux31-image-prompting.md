# FLUX 3.1 Image prompting — mandatory scene-aware photographic realism

This file governs **every** initial and follow-up `compose_update.prompt` in FLUX Person Compose Studio. Load it once when needed and apply it before drafting each generation caption; reload only if its context is missing or outdated. The objective for photographed source scenes is a coherent, convincingly natural camera photograph, with particular attention to skin and hair. Apply the baseline semantically and selectively, **not verbatim** as a boilerplate paragraph or keyword stack. A prompt is still a concise description of the specific final image. The user's explicit appearance/style selections and the source image take precedence; never force photographic rendering onto an explicitly nonphotographic source or request. No prompt can guarantee that an output is indistinguishable from a photograph.

## Mandatory photorealism preflight for every photographic prompt

1. **Skin:** Describe natural, age- and identity-appropriate skin texture where visible: subtle pores, fine lines, small tone/undertone variations, natural asymmetry and physically plausible highlights, soft shadows and translucency. Retain the reference person's real complexion, facial proportions and distinctive features. Preserve believable lips, eyelids, neck, ears and hands. Prefer a naturally photographed appearance to cosmetically polished or artificially smooth surfaces. Do not invent blemishes, freckles, makeup or age changes absent from the references or user choices.
2. **Hair:** Preserve the confirmed hairstyle, parting, color, length, density, texture and chosen fall. Where hair is visible, convey believable scalp attachment and hairline, fine strand separation, variable strand thickness, natural groupings, occasional subtle flyaways, tapered ends and physically plausible highlights and interior shadows. Match root-to-tip direction, gravity, pose, shoulder/clothing contact, occlusion and the scene's actual conditions. Never add wind, extensions, extra length, braids or styling not chosen by the user. Do not over-specify individual hairs when the person occupies only a small part of the frame.
3. **Optics:** Match the original image's viewpoint, perspective, depth of field, focus, sharpness, exposure, white balance, contrast and photographic texture. Keep details naturally resolved rather than adding invented lens models, film grain, cinematic bokeh, HDR, excessive sharpening or generic '8K' superlatives.
4. **Lighting:** Match the actual scene's direction, color, softness and intensity of light across skin, hair, clothing and background. Integrate believable specular reflection, ambient fill, local occlusion and contact shadows only where physically applicable.
5. **Anatomy and integration:** Maintain natural face/body proportions, hands, limbs, weight balance, pose, scale, perspective, occlusion, contact with the floor/furniture and material interactions. Preserve untargeted scene content and existing composition. The added or replaced person must belong to the same captured moment as the environment.
6. **Final consistency:** Check that hair, skin, clothing and setting share the same photographic treatment. Favor authentic human variation over airbrushed perfection. Remove contradictory quality descriptors. Express only the scene-relevant cues needed to achieve the effect; do not append a rigid six-section prompt or negative-prompt list.

## Caption construction

1. Inspect actual saved reference pixels, [roles/map](draft-rules.md#reference-roles), confirmed answers and optional purposes. Lead with image medium and primary change: e.g. edit photograph in <ref_image_0>, replace the specific target with identity from <ref_image_1>; insertion names grounded placement. Preserve base canvas/viewpoint.
2. Describe ONE observable final frame: target, body orientation/pose, hand/foot/weight/support geometry, expression/gaze, selected garments/materials, hairstyle and precise root-to-tip drape/endpoints, contact/occlusion/scale/perspective. Use only confirmed or visibly implied props/weather/appearance; optional refs contribute only requested traits. Resolve [named products](product-references.md) before submission.
3. Match source light, optics, sharpness/shadows and medium using the photographic preflight above where applicable. Add one short preservation statement for untargeted scene content/framing. Source/user nonphotographic intent wins over defaults.
4. Write concise specific natural language, usually one paragraph or 1–3 focused paragraphs for complex shots, no fixed word count. Commit to resolved choices: no hedges/alternatives, vague quality buzzwords, redundant rephrasing or invented lenses/bokeh/grain/HDR. Prefer affirmative end states over negative-prompt inventories; explicit removal/replacement is allowed. Exact user-requested visible text uses its precise string in double quotes with placement/style; invent no text.
5. Use <person_1>/<hair_1> only when matching rows exist; [box encoding/measurement](bounding-box-edits.md) owns geometry. Never paste layout JSON/coordinates into caption. No unsupported negative-prompt/seed/strength/style/image-map/API controls. [Resolution](prompt-and-settings.md) and [grounding](grounding-configuration.md) are settings, not caption adjectives.
6. [Revisions](saved-work.md#revision-execution) rewrite the complete selected-version final-image caption, replace conflicting wording and retain unaffected choices/layout. Original uploaded references remain inputs, never generated output; a short delta alone is insufficient.

## Saved prompt quality gate

Before every prompt save and submission verify: correct roles/tags; every confirmed choice unambiguous and noncontradictory; specific measurable details; appropriate natural skin/hair cues; feasible anatomy/contact/scale/occlusion; source-consistent medium/light/focus/optics; preserved untargeted content; measured rows agree with position/hair landmarks; no JSON/pseudo-parameters, keyword recital or invented style/features; follow-up caption complete. Then [state-read](context-and-recovery.md#state-reads) the saved prompt/layout/references/resolution. Repair failed checks on the same draft before [preflight](generation-rules.md#intent-and-preflight).

## Illustrative final-frame caption (not a universal template)

Edit the outdoor street photograph in <ref_image_0> by replacing the seated woman at frame-right with <person_1>, the person from <ref_image_1>, preserving her facial identity, complexion and natural skin texture. She sits at the curb with her elbow on a bent knee and both feet resting naturally on the cobblestones, wearing the confirmed sage cotton T-shirt and beige trousers. Her selected long, straight, light-brown hair follows its confirmed parting and drapes over one shoulder toward her lap in naturally separated strands with subtle flyaways and tapered ends. Match the existing afternoon illumination, street-level viewpoint, camera sharpness and realistic contact shadows. The storefronts, cobblestones and other people retain their source appearance and framing.

The illustration is not a default pose, outfit, hair arrangement, time of day or person identity. The real caption must be derived from the user's saved choices and actual images.

## References and scope

- BFL FLUX 3.1 Image: https://docs.bfl.ai/flux_3_1/flux31_image_overview.md
- FLUX 3.1 Image editing and layout guidance: https://docs.bfl.ai/flux_3_1/flux31_image_edit.md
- General FLUX-family prompting: https://docs.bfl.ml/guides/prompting_unified_building
- Multi-reference roles: https://docs.bfl.ml/guides/prompting_editing_multi_reference
- Affirmative prompt practices: https://docs.bfl.ml/guides/prompting_unified_technical
- Studio-specific geometry: `bounding-box-edits.md`; pose and hair guidance: `pose-recommendations.md`, `hair-fall-recommendations.md`.

These are prompt-writing instructions, not new FLUX API parameters or a modification to the Studio backend.
