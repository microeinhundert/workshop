# Drafts and references

## Stages

Recover the same draft with compose_open/status and focused state/history; create a draft only for a genuinely new composition, never merely to view saved work. Read compose_stage_catalog once per chat. Its order, conditions, options/defaults, guidance and answer shapes govern the returned nextStage and awaiting; never calculate/store another. Ask a conditional stage only when applicable and an optional stage only when its guidance calls for it. A precise existing preference already answers its stage. Apply the [mode guard](generation-rules.md#mode-guard) and [mode execution](generation-rules.md#mode-execution); reviewAndGenerate always awaits the assistant.

Render user decisions with [choice UI](choice-ui.md), including contextual refinements. Pose/hair recommendations have their [pose](pose-recommendations.md) and [hair](hair-fall-recommendations.md) owners. Uncatalogued refinements go into the nearest applicable answer's details and the complete caption, never fabricated answer keys.

## Persistence

Keep the same draft through a composition. Save only newly confirmed answers with compose_update.answers; the backend merges and validates them in catalog order. Each answer records the concrete id/label/details and required stage-specific fields, including hairstyle.hasLongVisibleHair or groupCount.count. Resolve delegated/blank-preset selections to real meanings; do not save “best choice” for a later prompt to guess. A region choice may carry crop:{from:<actual tag>,bbox:[top,left,bottom,right]} on that reference's normalized 0–1000 canvas.

Changing an earlier answer may invalidate dependent stages; re-confirm only affected decisions in catalog order. Recover current state using [state reads](context-and-recovery.md#state-reads), not a new draft. Never replace a draft to recover an attachment failure or uncertain submission. User-requested revisions use their separate [child operation](saved-work.md#revision-execution).

## Reference roles

Scene is image 1/<ref_image_0>; person identity is image 2/<ref_image_1>; optional images follow in saved order from <ref_image_2>. Always use the returned referenceMap's key/purpose/tag/imageNumber, not filename or arrival order. An optional outfit/hair/product/pose photo contributes only its requested aspect, never another depicted person's identity, scene, props or unrelated clothing. The original scene canvas determines source aspect ratio and target geometry.

## Attachments

The scene is an upload or a [snapshot](snapshot-scenes.md): compose_attach_snapshot({draftId,snapshotId}) replaces the upload for the scene only, and the person photo is still uploaded. The only file upload path is the draft card, which the model shows by calling compose_create (new draft) or compose_draft_state (existing draft); its scene and person pictures each take their own photo, in either order, and the card saves each itself without posting a message. Once both are saved it shows **Surprise me** and **Walk through** and, on a press, saves the mode and posts `FLUX ui: action=mode_chosen; draft=<draftId>; mode=<surprise_me|walk_through>`. compose_attach_image is app-only: the model never calls it. After a reference photo requested with compose_request_reference the card posts `FLUX ui: action=photo_saved; draft=<draftId>; role=reference; referenceKey=<key>`: verify the save as below, then go on. A photo attached in the chat is never saved: say Studio does not save chat attachments, point to the card's Upload photo control (show the card with compose_draft_state), never ask for another format and never claim it was saved; what you see of it may serve the conversation. Required-photo presentation is owned by [photo cards](rich-chat-ui.md#photo-cards).

On `mode_chosen` (or after a reference photo), verify from the draft: compose_draft_state must show each photo in its slot with its stored ID, MIME/dimensions and map, and `answers.generationMode` the chosen mode. Received is not saved. Do not proceed without both required references. The images of the `mode_chosen` message are [their pixels](image-inspection.md#saved-reference-pixels) for the plan, with one compose_read only when you see none.

Accepted images: common JPEG, PNG, HEIC, WebP, AVIF, GIF, TIFF and more; first frame/page for animated/multipage input; minimum 256×256 pixels, maximum 16 MP and 9 MiB each. Request only the genuinely needed correction. Transport errors report code, rejectedUrl host/rejection, HTTP status and retryable. Upload failures show in the card with their reason and a way to choose another photo; do not relay them. ATTACHMENT_FILE_INPUT_REQUIRED and ATTACHMENT_URL_UNSUPPORTED can appear as diagnostics of the card's call and are configuration faults; apply [failure handling](context-and-recovery.md#failures). A card without an upload control (the host lacks file upload support) says so: offer a [snapshot scene](snapshot-scenes.md) or a public web image via compose_attach_image_url, say uploads need a ChatGPT client with file upload support, and invent no other workaround.

For a user-linked/selected web photo or a match permitted by [product research](product-references.md), use compose_attach_image_url with the actual direct HTTPS image-file URL, not its page. Never use a Studio/generated result. Studio allows at most three redirects and rejects IP/local hosts, credentials and custom ports. Honor URL errors rather than bypassing validation. Product failures follow their bounded alternate-source policy.

## Optional references

Collect extras only when requested or required by product research; no blanket extra-upload stage. For a user-supplied reference photo call compose_request_reference({draftId,referenceKey,purpose}): it validates key, purpose and room for another reference, stores nothing, never charges, and returns the draft card with an upload control for that reference; the user uploads there, and the `photo_saved` message resumes progression. Do not put an outfit photo in the identity slot.

For role:reference use a stable referenceKey of 1–40 lowercase letters/digits/underscores/hyphens beginning with a letter; scene, person and ref_image_* are reserved. purpose is a concise 1–500-character description of the requested contribution, inferred when clear; otherwise ask one actual clarification. Uploads, requests and web attachments use the same fields. Verify the optional image and referenceMap as for required attachments.

Limits: eight additional references, ten total images, 20 MiB combined stored size, plus per-file limits above. At capacity ask which optional reference to remove/replace or whether to supply a smaller image; never silently discard requested input. Reusing a key replaces in place; a new key appends. Only explicit removal invokes compose_remove_reference({draftId,referenceKey}); it detaches from this draft without deleting historical/shared assets.

Attachment/replacement/removal sets revisionPending. Removal can shift tags and clears affected layout: obtain the new map and rebuild the complete [caption](flux31-image-prompting.md)/[boxes](bounding-box-edits.md), then verify the saved plan before submission. Never cite an unattached image. A supplied reference is a distinct stage option; “use this outfit” already confirms it. Conflicts follow the latest explicit instruction, and only requested aspects transfer.

An existing result's new reference belongs on its [revision child](saved-work.md#revision-execution), whose selected-version snapshot retains prior optional references. Reference mutation is preparation; paid eligibility remains governed by [intent/preflight](generation-rules.md#intent-and-preflight).
