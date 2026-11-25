# FLUX 3 Image prompting — mandatory scene-aware photographic realism

This file governs **every** initial and follow-up `compose_update.prompt` in FLUX Person Compose Studio. Load it once when needed and apply it before drafting each generation caption; reload only if its context is missing or outdated. The objective for photographed source scenes is a coherent, convincingly natural camera photograph, with particular attention to skin and hair. Apply the baseline semantically and selectively, **not verbatim** as a boilerplate paragraph or keyword stack. A prompt is still a concise description of the specific final image. The user's explicit appearance/style selections and the source image take precedence; never force photographic rendering onto an explicitly nonphotographic source or request. No prompt can guarantee that an output is indistinguishable from a photograph.

## Mandatory photorealism preflight for every photographic prompt

1. **Skin:** Describe natural, age- and identity-appropriate skin texture where visible: subtle pores, fine lines, small tone/undertone variations, natural asymmetry and physically plausible highlights, soft shadows and translucency. Retain the reference person's real complexion, facial proportions and distinctive features. Preserve believable lips, eyelids, neck, ears and hands. Prefer a naturally photographed appearance to cosmetically polished or artificially smooth surfaces. Do not invent blemishes, freckles, makeup or age changes absent from the references or user choices.
2. **Hair:** Preserve the confirmed hairstyle, parting, color, length, density, texture and chosen fall. Where hair is visible, convey believable scalp attachment and hairline, fine strand separation, variable strand thickness, natural groupings, occasional subtle flyaways, tapered ends and physically plausible highlights and interior shadows. Match root-to-tip direction, gravity, pose, shoulder/clothing contact, occlusion and the scene's actual conditions. Never add wind, extensions, extra length, braids or styling not chosen by the user. Do not over-specify individual hairs when the person occupies only a small part of the frame.
3. **Optics:** Match the original image's viewpoint, perspective, depth of field, focus, sharpness, exposure, white balance, contrast and photographic texture. Keep details naturally resolved rather than adding invented lens models, film grain, cinematic bokeh, HDR, excessive sharpening or generic '8K' superlatives.
4. **Lighting:** Match the actual scene's direction, color, softness and intensity of light across skin, hair, clothing and background. Integrate believable specular reflection, ambient fill, local occlusion and contact shadows only where physically applicable.
5. **Anatomy and integration:** Maintain natural face/body proportions, hands, limbs, weight balance, pose, scale, perspective, occlusion, contact with the floor/furniture and material interactions. Preserve untargeted scene content and existing composition. The added or replaced person must belong to the same captured moment as the environment.
6. **Final consistency:** Check that hair, skin, clothing and setting share the same photographic treatment. Favor authentic human variation over airbrushed perfection. Remove contradictory quality descriptors. Express only the scene-relevant cues needed to achieve the effect; do not append a rigid six-section prompt or negative-prompt list.

## FLUX 3 Image prompt construction

- **Actual medium and operation first.** For a photographed source, begin with a concise instruction such as 'Edit the photograph in <ref_image_0> by replacing [specific subject] with the person from <ref_image_1>.' For adding, state the precise grounded placement. Preserve the original scene's image medium and framing.
- **Reference roles are fixed.** `<ref_image_0>` is the scene, camera framing and environmental lighting; `<ref_image_1>` is the person's facial identity, skin tone, build and selected appearance. Additional `<ref_image_2>` onward references contribute only the explicitly requested clothing, hairstyle, pose or accessory; verify tags in `referenceMap`. Never borrow unrelated props or another face from optional references.
- **Describe one final frame.** State the confirmed target, placement, body geometry, pose, hand/foot contact, expression, gaze, garments/fabrics, hairstyle and precise hair-drape endpoints. Distinct selected hair arrangements must stay distinct. Avoid introducing new props, weather, accessories or changes of hairstyle.
- **Make photographic cues context-specific.** For close portraits, subtle natural skin texture, hairline and strand details can be relevant; for distant people, prioritize matching scale, light, silhouette, sharpness and natural shadow integration. Keep the resulting caption concise, usually one paragraph or two to three focused paragraphs for complex compositions.
- **Ground light and optics in source.** Do not fabricate time of day, studio lights, lens models, bokeh, film grain, cinematic treatments or depth of field. Preserve the original scene's color and exposure behavior.
- **Physical placement:** Ensure correct support, posture, occlusion, shadows, contact and perspective. Untargeted architecture, bystanders and ground retain their original appearance. This can be stated in a short preservation clause.
- **Boxes:** Use `<person_1>` and optionally `<hair_1>` only if those exact named rows exist in `compose_update.boxes`. Boxes are normalized 0–1000 `[top,left,bottom,right]` on the original scene, measured rather than invented. Do not paste JSON box tables or coordinates into prompt prose; do not create boxes for unchanged architecture.
- **No unsupported controls:** No standalone negative prompts, seeds, strength, style parameters, image maps, manually added grounding settings or other invented API fields. Prefer affirmative descriptions of the intended end state. Explicitly describing a replacement/removal operation is fine.
- **Follow-up revisions:** Rewrite the entire coherent final-image caption from the original scene and person references, integrating the requested edit while preserving all previously confirmed choices. Do not submit the generated output as a new source, and do not save only a delta instruction.
- **Literal text:** If user requests exact text in the image, reproduce the string in double quotes and describe its placement. Do not invent text, signage or branding.
- **Resolution:** Use `compose_update.resolution` only for explicitly requested output classes (`768sq`, `1k`, `1.5k`, `2k`, `4k`, `match_input`), not prompt adjectives. Studio defaults to 2k with automatic source aspect ratio.

## Required quality gate before every `compose_update.prompt` and automatic submission

Verify (a) correct reference roles and saved tags; (b) all confirmed choices, including exact hairstyle and hair fall, appear without contradiction; (c) appropriate lifelike skin and hair cues have been integrated naturally for photographic sources; (d) physical contact, anatomy, lighting, focus and scene optics agree; (e) unchanged content remains preserved; (f) measured boxes agree with text; (g) no keyword-stuffed photo-quality recital, negative-prompt inventory or unrequested stylistic additions; (h) follow-up prompts are complete; and (i) `compose_read` confirms the saved prompt, layout, references and resolution. Repair failed checks on the same draft before automatically submitting the requested generation.

## Illustrative final-frame caption (not a universal template)

Edit the outdoor street photograph in <ref_image_0> by replacing the seated woman at frame-right with <person_1>, the person from <ref_image_1>, preserving her facial identity, complexion and natural skin texture. She sits at the curb with her elbow on a bent knee and both feet resting naturally on the cobblestones, wearing the confirmed sage cotton T-shirt and beige trousers. Her selected long, straight, light-brown hair follows its confirmed parting and drapes over one shoulder toward her lap in naturally separated strands with subtle flyaways and tapered ends. Match the existing afternoon illumination, street-level viewpoint, camera sharpness and realistic contact shadows. The storefronts, cobblestones and other people retain their source appearance and framing.

The illustration is not a default pose, outfit, hair arrangement, time of day or person identity. The real caption must be derived from the user's saved choices and actual images.

## References and scope

- BFL FLUX 3 Image: https://bfl.ai/models/flux-3-image
- FLUX 3 Image klein and layout guidance: https://github.com/black-forest-labs/flux-3-image-klein
- General FLUX-family prompting: https://docs.bfl.ml/guides/prompting_unified_building
- Multi-reference roles: https://docs.bfl.ml/guides/prompting_editing_multi_reference
- Affirmative prompt practices: https://docs.bfl.ml/guides/prompting_unified_technical
- Studio-specific geometry: `bounding-box-edits.md`; pose and hair guidance: `pose-recommendations.md`, `hair-fall-recommendations.md`.

These are prompt-writing instructions, not new FLUX API parameters or a modification to the Studio backend.
