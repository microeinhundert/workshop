#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenFit.generated.h"

/**
 * How a use's picture stands in its frame: `EScreenFit`. The whole picture is the one the main wall and its wings show
 * together.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenFit : uint8
{
	/**
	 * Drawn for the frame's own proportions, so that it fills it, and on past its edges.
	 */
	Fill,

	/**
	 * The whole picture as large as the frame lets it stand, in black.
	 */
	Fit,

	/**
	 * The whole picture stretched to the frame: on the canvas, to all the panels of the use as they hang at rest.
	 */
	Stretch,

	/**
	 * The whole picture as large as the frame lets it stand, over and over beside itself.
	 */
	Repeat,

	/**
	 * The same, every second one mirrored, so that no seam shows.
	 */
	Mirror,
};
