#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenLook.generated.h"

/**
 * The LED wall's look for an act: `EScreenLook`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenLook : uint8
{
	/**
	 * A corona of filaments round the wall's centre.
	 */
	Corona UMETA(DisplayName = "Corona"),

	/**
	 * One horizon line drifting across a dark wall.
	 */
	Horizon UMETA(DisplayName = "Horizon"),

	/**
	 * The corona with rings that pulse out on the beat.
	 */
	Rings UMETA(DisplayName = "Rings"),

	/**
	 * Chevrons fanning out from the centre.
	 */
	Chevron UMETA(DisplayName = "Chevron"),

	/**
	 * Warm stripes over a patchwork, the lower half of the wall only.
	 */
	AmberStripes UMETA(DisplayName = "AmberStripes"),

	/**
	 * The stripes in magenta.
	 */
	MagentaStripes UMETA(DisplayName = "MagentaStripes"),
};
