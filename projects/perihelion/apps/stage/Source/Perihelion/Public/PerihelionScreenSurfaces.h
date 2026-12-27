#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenSurfaces.generated.h"

/**
 * The groups of LED panels a use covers. A selection counts a group's panels from the audience's left. Those that hang
 * at one place across the stage are one of its lines, in the order the wall, the wings, the booth, the rails, the flown
 * battens; its cells are the flown battens' banks, from the stage out into the hall, and every other panel is in the
 * first. A flown batten is one panel with two faces.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenSurfaces : uint8
{
	/**
	 * Every panel, 39 of them.
	 */
	All,

	/**
	 * The main wall.
	 */
	Wall,

	/**
	 * The ten wings beside it, five a side.
	 */
	Wings,

	/**
	 * The booth's front.
	 */
	Booth,

	/**
	 * The seven rails.
	 */
	Rails,

	/**
	 * The twenty flown battens.
	 */
	Battens,
};
