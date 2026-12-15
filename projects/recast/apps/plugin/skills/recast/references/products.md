# Named products

A named product (a specific sneaker, bag or watch the user asks the person to wear or hold) needs a picture FLUX can see.

- **The user supplied a usable photo** → Use it as a reference.
- **Otherwise** → Search public images for the exact model and variant, then for the side the settled pose shows, then the maker's or a retailer's gallery. Confirm the product on the source page and look at the image itself against the pose.
- **An exact match with a usable view** → Add the image's direct URL to `input_medias` as `{url}`, as a reference ([generate and deliver](generate-and-deliver.md#photos)). Note the model, variant and side in the plan, credit the source in the reply and say when its angle differs from the pose. If FLUX cannot read it, try one other verified image of the same product.
- **Ambiguous or unavailable** → Ask for the missing detail, a product photo, a different pose or leave to omit it. Never put in a look-alike or generate with a required product unresolved.
