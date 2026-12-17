---
name: recast
description: Use to place the person from one photo into another photo with FLUX, replacing someone in the scene or adding the person to it, and for every change, repeat, variation or lookup of such an image until the user leaves the task. Generates only with the FLUX MCP server's tools, never another image provider.
---

# Recast

Recast composes the **person** of one photo into the **scene** of another and keeps the person's identity and the scene's realism in every image. The images come from the FLUX MCP server's tools (`generate_image`, `generate_variations`, `vto`, `get_history`, `get_credits`, `request_upload_url`, `list_skills`, `get_skill`). Look the tools up by name; if they are missing or ask for a sign-in, ask the user to authenticate the `flux` server with `/mcp` and stop. Keep signed URLs, raw payloads and image bytes out of the chat.

Keep the **plan** of each composition in the conversation: the photos' media IDs or URLs in their order, the mode, the confirmed choices, the caption, the layout, the resolution and the request ID of every image made from it. Later turns change the plan, never rebuild it from memory of the result.

## Which operation?

Read the request against the plans already in the conversation. Ask which image is meant when more than one could be.

- **Find earlier images** → `get_history`. List the images it returns by date and caption, with their request IDs, and ask which one is meant.
- **More of the same, unchanged** → `generate_variations` with the image's `request_id` ([generate and deliver](references/generate-and-deliver.md#variations)).
- **A different outfit on a finished image, nothing else changed** → `vto` ([generate and deliver](references/generate-and-deliver.md#outfit-only-changes)).
- **Any other change** → Change the plan: keep every choice the change does not touch, reopen only those it does, and build again from the original scene and person.
- **A new composition** → Gather the photos, then choose the mode.

## Gather the photos

The scene comes first and the person second; a further photo is a **reference** that contributes only the traits the user names (an outfit, a product, a pose). Get each photo into FLUX as [generate and deliver](references/generate-and-deliver.md#photos) describes, look at both before any question, and ask for whichever is missing. A missing scene the user names or describes, and a named product, are searched for on the web first ([photos from the web](references/web-search.md)); the person photo always comes from the user and is never searched for. A person photo whose face is hidden, tiny or shared with others gets one question about whom to use.

## Choose the mode

Ask with the `AskUserQuestion` tool, two options:

- **Surprise me**: "I choose the creative answers for you from your photos and preferences, then generate one image."
- **Walk through**: "Choose the creative details step by step, then generate one image."

Walk through is the default when the user leaves it open. Choosing either mode is the paid intent for one image.

## Make the choices

Resolve the [choices](references/questions.md) in their order.

- **Walk through** → Ask each choice with `AskUserQuestion`, one at a time, and wait ([questions](references/questions.md#asking-in-walk-through)).
- **Surprise me** → Decide each choice yourself from the photos and the user's stated preferences, in the same order, and ask only a blocking clarification. Name the decisions in one sentence when the image is delivered.

## Build every image

1. Settle the [pose](references/pose.md), the [hair fall](references/hair-fall.md) and any [named product](references/products.md) against the photos. Recheck them after a choice or reference changes.
2. Write the [caption as one final frame](references/one-final-frame.md) and measure its [layout](references/box-layout.md). Write the caption and every box `desc` to the [FLUX prompting rules](references/flux-prompting-rules.md) and run their [optimization pass](references/flux-prompting-rules.md#optimization-pass) before sending.
3. Check the plan against the request and every confirmed choice.
4. [Generate and deliver](references/generate-and-deliver.md) in this turn, only with paid intent.

## Spending

Every image spends the user's FLUX credits.

- **Paid intent**: choosing a mode for a new composition, asking for a concrete change, or asking to generate authorizes one image. It holds through the choices that follow. Uploads, answers, settings and advice alone authorize nothing.
- **More than one**: a request for several images without a number gets the count question ([questions](references/questions.md#count)); never assume a number, even in Surprise me.
- **Say the count first**: name how many images a call makes before making it.
- **Hold**: when the user asks to wait or only to prepare, finish the plan and stop before generating; generate only when they ask.
- **Stop** on request. A call already sent cannot be taken back; say so.
