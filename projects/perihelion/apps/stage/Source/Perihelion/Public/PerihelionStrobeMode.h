#pragma once

#include "CoreMinimal.h"

#include "PerihelionStrobeMode.generated.h"

/**
 * What a strobe of the field under the roof does with its light: `EStrobeMode` (`ShowFrame.h`).
 */
UENUM(BlueprintType)
enum class EPerihelionStrobeMode : uint8
{
	/**
	 * It burns.
	 */
	Steady UMETA(DisplayName = "Steady"),

	/**
	 * It flashes at its rate, or once where the rate is 0.
	 */
	Flash UMETA(DisplayName = "Flash"),

	/**
	 * It flashes at moments of its own, so that a share of the field is lit at once.
	 */
	Sparkle UMETA(DisplayName = "Sparkle"),
};
