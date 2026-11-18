# Scene-aware pose recommendations

Read before presenting the pose stage or recommending a follow-up pose. Use the actual saved scene, selected target or insertion location, person reference and any explicitly requested pose reference. This governs recommendations, not a new generation operation.

## Start from what is visible

Inspect the scene before writing options. Identify the subject's usable region and scale, ground plane, camera height/viewpoint, crop, perspective, visible seats/steps/curbs/walls/rails and their height and depth, free standing or walking space, and nearby people or objects that constrain movement. Use the confirmed replacement target or insertion position, not a different empty area elsewhere in the picture.

Recommend only physically supported arrangements. A bench, chair, armrest or prop must actually be visible before a pose relies on it. A narrow curb is not automatically a wide seat, and an open background is not automatically reachable space at the selected subject's depth. Do not invent a chair, cup, railing or extra floor area to make an idea work. Keep the existing camera and canvas; do not suggest a full-body action that needs a wider crop. In a tight portrait, vary visible torso/shoulder/arm geometry rather than claiming a specific hidden seat or revealing unseen legs.

Use clothing, hair and other constraints already confirmed by the user. Do not add questions for later stages simply to recommend a pose. Adapt an uploaded pose example to the actual geometry only when feasible, and label any adaptation honestly.

## Build a varied shortlist

When space permits, offer **four genuinely different scene-tailored recommendations**. Use at least two feasible posture or activity families where the scene allows them, such as seated rest, standing/leaning, or a walking pause. If the scene only supports seated poses, vary the seated body geometry instead of forcing a standing option.

Compare candidate poses across these dimensions: body height/support or movement; torso orientation/lean; arm and hand placement; leg arrangement/weight distribution; and relationship to visible scene features. Each recommendation should differ from its nearest neighbor in at least two meaningful dimensions. A different gaze, smile, label or mood on the same body arrangement is not another pose. Avoid a menu of four head-in-hand variants or a recurring default of thoughtful seated, cross-legged, and standing natural.

Make each short label distinctive, with one concrete sentence explaining the physical arrangement and why it fits this scene. Use only observable support claims. Do not bundle a new outfit, accessory, facial expression or gaze into the choice: those remain separate decisions unless the user already specified them. Do not change camera viewpoint or target placement merely to increase variety.

Put the best-fitting recommendation first and preselect it, without treating the default as confirmed before Continue. Scene pose, person-reference pose, or an optional uploaded pose can be additional choices only if they fit and contribute a distinct option; avoid duplicating a recommendation under another label. Include at most two source-pose alternatives, prioritizing an explicitly supplied pose reference over a less useful generic source option. Include Choose for me and optional Custom details using the existing shared radio-group + Continue UI. Keep the total at eight options or fewer. In a constrained crop or small region, show fewer strong alternatives and briefly explain the physical constraint rather than padding the menu. Custom without details resolves to the recommended pose.

## Examples of adaptation, not a fixed menu

- **A sufficiently deep curb or low step:** a forward seated rest with elbows lightly on knees and feet planted; an upright angled seat with ankles crossed and hands resting together; a sideways seat with one visible palm braced on the step and staggered feet. A fourth might be an adjacent standing weight shift only if the selected region has enough ground and headroom.
- **A visible bench with clear space in front:** an upright centered seat with feet planted and hands on thighs; a diagonal seat with one ankle drawn back and an arm resting along a visible backrest; a forward perch with separated feet and hands clasped. A standing lean or walking pause beside it is conditional on the target position, furniture and open path actually allowing it.
- **A narrow doorway:** a balanced three-quarter stance with hands relaxed at the sides; a shoulder lean on the visible jamb with one knee softened; an asymmetric stance with one hand lightly braced on the jamb. A threshold step needs actual clearance. Do not invent room for a broad walking stride.
- **An open path:** a planted frontal stance with a gentle weight shift; a mid-stride walk with natural opposite-arm swing; a sideways pause with staggered feet and hands loosely joined; a three-quarter stance with weight on the rear leg and one arm relaxed away from the torso. Tailor these to the path width, subject scale and crop.
- **A close seated portrait or tightly cropped interior:** focus on visibly different torso angles and arm arrangements that fit the existing framing. Use existing support only when seen. Do not imply that changing the head angle alone is a wholly new body pose.

These examples are not option templates to copy regardless of the uploaded image. Do not offer mutually incompatible actions just to reach four options.

## Persist the meaning, not just the label

Use stable lowercase snake_case IDs tied to the actual proposed geometry, such as curb_forward_rest, bench_diagonal_seat, doorway_shoulder_lean or path_mid_stride. Preserve the mapping for the current menu; on resume, an ID must keep its saved meaning. Existing saved legacy IDs remain valid and should be interpreted from their stored description rather than silently remapped.

Save compact menu definitions (ID, label, one-sentence geometry) under choices.workflow.pose_options and the relevant visible scene constraint under choices.workflow.pose_context, merging the full existing choices object. Keep this menu/context block compact (about 1,500 characters or less), replace it rather than accumulating earlier menus, and preserve confirmed choices. When the user selects one, persist its explicit description in choices.workflow.confirmed.pose.details. Resolve Choose for me to one actual candidate and store that geometry; do not leave the final prompt to guess what “best pose” meant.

If the user asks for more or different ideas, stay at the pose stage, retain confirmed target and scene constraints, and propose a fresh distinct shortlist. Do not repeat the previous options with renamed moods. Honor a precise typed or spoken pose request directly when it is feasible; ask only one selectable clarification when required. A target/placement change may invalidate a pose, so reassess only affected choices.

Use the chosen support, torso, arms/hands, legs/weight and contact details in the complete final-image caption and relevant layout rows. Keep separate expression/gaze choices intact. For follow-ups, revise the complete prompt and generate a fresh composition from original references, preserving prior versions. Recommending or selecting a pose never starts a paid generation.

