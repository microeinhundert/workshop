# The layout

The layout is the `bounding_boxes` of the `generate_image` request: one row per element the composition places or changes ([bounding boxes](https://docs.bfl.ai/flux_3_1/flux31_image_bounding_boxes.md)). Boxes guide the composition; they do not lock pixels, so the caption still says where everything is.

## Measuring

- **Coordinates** are `[y_min, x_min, y_max, x_max]` from 0 to 1, rounded to three decimals: top and bottom divided by the image's height, left and right by its width. Clip them to the frame.
- **Target boxes** (`tgt_bbox`) are measured on the scene, whose frame the result keeps (`aspect_ratio: "match_first_image"`). **Source boxes** (`src_bbox`) are measured on the image the row comes `from`: `ref_image_0` is the scene, `ref_image_1` the person photo, `ref_image_2` and on the references, in `input_medias` order.
- **Rough proportions** are enough: give each box the shape of what it holds, with room for the pose. Scale it against the scene's people and objects at that depth, and put the feet or seat where the scene's ground or support is.

## Rows

| Element                                           | Row                                                                                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The person, in a new pose                         | `{"id": "person_1", "from": "target", "tgt_bbox": […], "desc": …}`                                                                                            |
| The person, in their own pose from their photo    | `{"id": "person_1", "from": "ref_image_1", "src_bbox": [the person in their photo], "tgt_bbox": […], "desc": …}`                                              |
| Replace: what the person box leaves of the target | Add `{"id": "removed_1", "from": "ref_image_0", "src_bbox": [the target in the scene], "tgt_bbox": null}` for any part of the target outside `person_1`'s box |
| A changed hair outline                            | `{"id": "hair_1", "from": "target", "tgt_bbox": […], "desc": …}` where the hair reaches beyond the person box                                                 |
| A product or garment from a reference             | `{"id": "bag_1", "from": "target", "tgt_bbox": […], "desc": …}`, its `desc` naming the reference's tag                                                        |

- **Replace** puts `person_1`'s box over the target, grown or shrunk to the new pose.
- **A `"target"` row never has a `src_bbox`**: sending both fails with HTTP 422.
- **Only what changes** gets a row. A hair-only or outfit-only change still keeps the full `person_1` row.

## Checks

Each `id` is unique, short and lowercase (`person_1`, `hair_1`), starts with a letter and is cited exactly once in the caption as `<person_1>`. Each `desc` is one or two affirmative sentences on that element alone, naming its source image's tag and agreeing with the caption ([box tokens](flux-prompting-rules.md#box-tokens-and-descriptions)). Check scale, the face inside the person box, contact points and hair endpoints against the caption. A box that covers something the preservation sentence keeps moves within the chosen placement, or the conflict goes to the user before generating.
