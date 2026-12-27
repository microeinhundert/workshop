#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenReveal.generated.h"

/**
 * How a drawing on the screens is uncovered: `EScreenReveal`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenReveal : uint8
{
	/**
	 * Behind an edge that moves across it.
	 */
	Across,

	/**
	 * From its centre out.
	 */
	FromCentre UMETA(DisplayName = "FromCentre"),
};
