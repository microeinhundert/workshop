# Photos from the web

When a photo the composition needs is not in the chat, look for it with ChatGPT's own web search (its image results where it offers them) before asking the user for it. This reference owns what is searched, how a find is checked, how it reaches FLUX and how it is credited.

## What is searched

- **A named product** → Search without asking, in both modes, as soon as the request names it ([named products](products.md)).
- **A scene the user names or describes but has not supplied** ("put me on the Brooklyn Bridge at night") → Search, then let the user choose ([a scene from the web](#a-scene-from-the-web)).
- **The person** → Never. The person's identity comes only from a photo the user supplies: never search for the person by name or likeness, and never use a found photo of them. Ask the user for the photo instead.

## Searching

- **Query the exact thing**: the model and variant of a product, the place and its viewpoint for a scene, then the side or angle the plan needs.
- **Prefer the image's owner**: the maker's or a retailer's gallery for a product; for a scene, freely licensed collections first (Wikimedia Commons, Openverse, Flickr photos under a Creative Commons licence), then other pages. Show the same photo found on several sites once.
- **Confirm on the source page** that it shows exactly the item or place (name, variant, color, location), and read its creator and licence there. A result's thumbnail alone confirms nothing.
- **Look at the image itself against the plan**: the view and angle, the light, enough resolution for the detail the composition needs, and no watermark, collage, mock-up or render over the subject. A scene must be a real photograph.

## Handing a find to FLUX

- **The image file** (not the page) is downloaded from its direct URL and uploaded to the Library ([photos](generate-and-deliver.md#photos)). Its asset ID goes into the plan in its place, with its source page beside it.
- **When it cannot be downloaded or uploaded**, try one other verified image of the same item or place, then ask the user for a photo.
- **When search is off or finds nothing usable**, say so in one sentence and ask for a photo or a public link. Never generate a named product or a named place from the caption alone in its place.

## Crediting

In the reply that delivers the image, credit each found photo in one sentence: its source page, and for a scene its creator and licence, including any share-alike or attribution terms. Say when a found image's angle differs from the plan. Never present a composite on a found scene as a record of a real event.

## A scene from the web

1. **Search** the place the user named or described, as above. For Replace, keep only photos with a visible person whose face can be replaced; otherwise the scene allows only Add.
2. **Show up to four candidates**, each with its place, source and licence, and ask which to use with ChatGPT's questionnaire tool, one option per candidate plus "Search again" and "Upload my own photo". Ask in both modes: the scene is the user's photo, not a creative choice.
3. **The chosen photo is the scene**: it goes first in the plan, and the result keeps its frame and light like any scene's.
