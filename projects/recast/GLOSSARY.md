# Recast

The terms of Recast, the plugin for ChatGPT and for Claude Code that places a person from one photo into another on the FLUX MCP server: the plugins (`projects/recast/apps/plugin`, `@microeinhundert/recast-plugin`, one folder per platform) and their `recast` skill.

## Language

### Images

**Scene**:
The first photo, into which the person is placed; the result keeps its frame, light and everything the composition does not change. The **Caption** calls it image 1.
_Avoid_: Background, base image, target image

**Person**:
The second photo's subject, whose identity the result keeps: face, complexion, hairline, build and the hair's true color and texture. The **Caption** calls the photo image 2.
_Avoid_: Subject, model, reference person

**Reference**:
An optional further photo that contributes only the traits the user asked for, such as an outfit, a product or a pose; the **Caption** calls it image 3 and on.
_Avoid_: Extra image, style image

### Composing

**Operation**:
Whether the **Person** replaces someone in the **Scene** (**Replace**, at a **Target**) or joins it (**Add**, at a **Placement**).
_Avoid_: Action, edit type

**Target**:
The one visible person of the **Scene** that a Replace swaps out, named by what tells them apart.
_Avoid_: Victim, main subject (unless it is one)

**Placement**:
Where an Add puts the **Person** in the **Scene**, in words such as "left foreground" or "beside the seated group", never in coordinates.
_Avoid_: Position, location, coordinates

**Mode**:
Who makes the creative choices: **Surprise me** (Recast makes them all from the photos) or **Walk through** (the user makes them one question at a time).
_Avoid_: Flow, style, wizard

**Choice**:
One creative decision of a composition, asked in a fixed order in Walk through and resolved by Recast in Surprise me: operation, target or placement, pose, clothing, hairstyle, hair fall, expression, gaze, accessories, framing, and on request lighting and count.
_Avoid_: Step, stage, setting

**Caption**:
The one paragraph that describes the finished image, written to the FLUX prompting rules: scene and identity, pose and expression, appearance, integration, preservation.
_Avoid_: Prompt text, instructions, description

**Layout**:
The bounding boxes sent with the **Caption**: where the person and every other changed element go in the result, each with its id, its normalized box and a short description.
_Avoid_: Boxes, regions, mask

### Spending

**Paid intent**:
A request that authorizes spending credits on images: choosing a mode for a new composition, asking for a concrete change, or asking to generate. Uploads, settings and advice carry none.
_Avoid_: Consent, approval, confirmation
