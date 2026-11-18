# Varied, scene-aware hair fall

Read before offering hair_drape recommendations or a follow-up change to how hair hangs. This stage changes the arrangement of existing hair, not its haircut, length, texture, color, parting, tie/braid structure or the person's pose.

## Start with the selected person and scene

Use the saved scene, selected target/placement, confirmed pose, hairstyle, intended length and outfit, plus any explicitly requested hair reference. Inspect which shoulder and torso surfaces face the camera; head/neck tilt; visible arms and their positions; lap, seat and surrounding supports; clothing silhouette and collar; crop; and the space available for the hair's actual length.

The same hair falls differently on a standing figure, a forward seated pose and a turned torso. Recommendations should reflect that geometry. An optional reference can guide the requested hair traits, but its fall must fit the selected pose rather than importing an incompatible body orientation.

Preserve established traits. Do not turn loose hair into a ponytail, change a half-up style into all-loose hair, unbraid a braid, add a clip, or lengthen hair to create another option. For a half-up style, vary the loose portion; for a single ponytail or braid, vary the feasible route of that existing tail rather than splitting it into new styles. Short or fully hidden hair normally needs no drape question. A precise user request already answers this stage.

## Recommend a real range of silhouettes

Offer **six distinct, feasible drapes** when the hair and pose support them. Make the shortlist differ across several useful dimensions:

- Distribution in front of versus behind the shoulders and torso.
- Balanced versus asymmetric volumes and the visible outline on each side.
- Route along a shoulder/chest, alongside the body, or across an already visible lap when length permits.
- End placement and natural contact/occlusion against confirmed clothing, arms, seat or visible ground.

The set should cover several different flow patterns, not just mirrored left/right versions or several labels for essentially the same one-shoulder fall. Side changes can matter, but they should not be the entire source of variation. A different gaze, smile, hair color or hair length is not a drape alternative.

Possible directions include a balanced front fall, an uneven two-sided front fall, a consolidated over-one-shoulder route, an asymmetric front/back split, a mostly-back silhouette with a visible side section, or a shoulder-to-lap route for sufficiently long seated hair. For an appropriate turned view, a back-dominant fall with a different visible outer contour may supply another direction. Choose six that are actually distinct in this particular image rather than blindly copying this list; a concealed or indistinguishable route is not another recommendation. These are ideas to adapt, not a required fixed menu. Omit any direction incompatible with the selected hairstyle, framing or geometry.

Each option needs a short label and one concrete sentence explaining the visible route and endpoint. State sides consistently as frame-left/frame-right (the viewer's left/right); do not switch between camera-relative and subject-relative sides without clarifying the mapping. Pick the most natural scene fit as the first/preselected recommendation, but wait for Continue before treating it as confirmed.

Use the normal single radio-group + Continue UI. At most nine options: six recommendations, an optional distinct reference fall when feasible, Choose for me, and optional Custom. Use fewer recommendations only when the actual hairstyle, length, pose or crop prevents six distinct feasible arrangements; briefly explain that constraint. Do not stop at four out of habit or count Choose for me, Custom or a duplicate reference fall as one of the six recommendations. A blank Custom resolves to the recommended option. Choose for me resolves to a specific proposed route; save that route rather than leaving the final prompt to invent one.

## Fit the hair to physical context

Keep the selected root-to-tip length consistent across routes. Do not extend or shorten the hair merely to reach a different body landmark. Use observable landmarks and the projected path through the selected pose, not fabricated centimetre measurements. If the tip is out of frame or genuinely occluded, say where the visible hair leaves the frame or passes behind the body rather than promising visible tips.

Hair should follow gravity and the surfaces it actually touches, with credible continuity from roots to ends. Front sections can follow the torso or lap when length allows; a back section may be occluded by a shoulder, arm or chair. Do not route hair through the body, a solid seat, a collar or another person. Avoid inventing wind for a swept silhouette; lateral drift needs visible evidence in the scene or an explicit user request. Soft natural separation and curved paths are useful, but not unsupported floating arcs.

Do not change the selected arm position to gather hair in a hand. Offer hand-held hair only when the confirmed pose already permits that action or the user requests a pose change. Likewise, do not add scarves, hair accessories, furniture or ground pooling solely to produce variation. Preserve the outfit contribution from an uploaded clothing reference. Consider face visibility and the identity reference when ranking options; face-obscuring arrangements should follow an explicit user preference rather than be imposed.

## Conditional examples, not a reusable menu

- **Standing, loose long hair:** a balanced front fall following both shoulders; an asymmetric front section with most volume behind the opposite shoulder; a mostly-back route with a narrow visible front section; a side-dominant fall following the angled torso. Tailor the volumes and endpoints to the actual length and camera view.
- **Seated, sufficiently long hair:** front sections following the torso toward the lap; a diagonal fall over one shoulder and along a visible thigh; a front/back split that keeps the opposite arm unobstructed; a mostly-back route alongside the body or visible seat edge. Hair reaches the lap, seat or floor only if its real length and the selected geometry permit it.
- **Turned or leaning pose:** distinguish the near-side outline from hair passing behind the far shoulder, adapt the route to the torso tilt and visible arms, and preserve continuity through occlusion. Do not mirror a front-facing menu blindly.
- **Half-up, ponytail or braid:** retain the tied structure and vary only feasible loose sections or the route of the existing tail over/behind a shoulder. Use fewer options if this cannot produce six distinct valid arrangements.
- **Tight crop:** vary visible front/back balance and shoulder framing. Describe sections that leave the image rather than inventing a visible full-length endpoint or changing the crop.

## Persist and carry the selected geometry

Use descriptive stable IDs such as balanced_front_drape, front_back_asymmetric, shoulder_to_lap or mostly_back_side_section, selected for the actual scene rather than as a universal bank. Keep existing saved IDs such as over_one_shoulder, split_both_sides and down_back valid according to their original saved descriptions; never silently assign them a new side or route.

Save compact ID/label/geometry definitions in choices.workflow.hair_drape_options and the relevant constraint in choices.workflow.hair_drape_context, merging the existing choices object. Keep this menu/context block about 1,500 characters or less and replace older unconfirmed menus rather than accumulating them. After selection, save the explicit distribution, side, route, contact and visible endpoints in choices.workflow.confirmed.hair_drape.details. Preserve other confirmed choices; unchosen menu definitions can be omitted once the selected geometry is fully recorded.

A request for more ideas stays at hair_drape and produces a fresh distinct shortlist within the same constraints. A changed pose, hairstyle, length or outfit may invalidate the drape: reassess only affected choices rather than restarting the full questionnaire.

Carry the selected route into the complete final-image caption and relevant hair-region description/bounds. Keep the full person layout for fresh versions; prompts and boxes must agree on hair silhouette, occlusion and endpoint. Recommending or selecting hair fall never triggers a paid generation. Follow-ups revise the prompt and generate fresh from original saved references, retaining earlier versions.


