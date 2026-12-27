#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenEffectKind.generated.h"

/**
 * What a layer of the screens' content can be put through: `EScreenEffect`. Each reads some of an effect's fields, over
 * ranges of its own, and Remote Control refuses the others beside it.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenEffectKind : uint8
{
	/**
	 * Blocks of one colour, `Size` picture units wide, 0.01 to 1.
	 */
	Pixelate,

	/**
	 * A turn of `Amount` degrees at the centre, -720 to 720, that dies out `Size` picture units from it, 0.05 to 4.
	 */
	Twirl,

	/**
	 * Noise with forms `Size` picture units wide, 0.05 to 4, that moves the place by up to half of `Amount` units
	 * either way, 0 to 2, and flows once round in `Beats`. `Seed` picks another.
	 */
	Warp,

	/**
	 * Thick slices three times `Size` picture units wide, 0.01 to 2, and thin ones half of it, that lie in the
	 * direction `Angle`, degrees, -360 to 360, and jump along it by up to `Amount` units, 0 to 4, eight times in
	 * `Beats`. Red, green and blue come apart along it where a slice jumped. `Seed` deals others.
	 */
	Glitch,

	/**
	 * A push forward by a share `Amount`, 0 to 4, every `Beats`.
	 */
	ZoomPulse UMETA(DisplayName = "ZoomPulse"),

	/**
	 * Every colour turned round the wheel by `Amount` degrees, -360 to 360, and once more round over `Beats`.
	 */
	HueShift UMETA(DisplayName = "HueShift"),

	/**
	 * Only what is brighter than `Amount`, 0 to 1, eased over `Size`, 0 to 1.
	 */
	Threshold,

	/**
	 * Light in `Count` steps, 1 to 64.
	 */
	Posterise,

	/**
	 * Dark for light.
	 */
	Invert,

	/**
	 * Light for a share `Amount` of every `Beats`, 0 to 1, dying away over a share `Size`, 0 to 1.
	 */
	Strobe,

	/**
	 * `Count` pictures over one another, 2 to 8, each `Size` of the layer's cycles behind the one before, 0 to 1, and a
	 * share `Amount` as bright, 0 to 1. A drawing shows as it was then: where it stood, how far it was
	 * drawn, filled and uncovered, and how strongly its elements showed. Its colours, `Glow` and `Level` are those of now.
	 */
	Echo,

	/**
	 * Red, green and blue drawn `Size` picture units apart, 0 to 1, in the direction `Angle`, degrees, -360 to 360.
	 */
	Split,
};
