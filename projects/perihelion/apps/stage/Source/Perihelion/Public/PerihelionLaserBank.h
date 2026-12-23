#pragma once

#include "CoreMinimal.h"

#include "PerihelionLaserBank.generated.h"

/**
 * The rig's banks of laser projectors, in the order of their projectors' indices: `ELaserBank` (`RigLayout.h`).
 */
UENUM(BlueprintType)
enum class EPerihelionLaserBank : uint8
{
	/**
	 * The low pair on stands beside the riser, projectors 0 and 1.
	 */
	Low UMETA(DisplayName = "Low"),

	/**
	 * The pair cantilevered from the ladders' masts, projectors 2 and 3.
	 */
	Wing UMETA(DisplayName = "Wing"),

	/**
	 * The pair hung under the front hang bar, high over the stage's front, projectors 4 and 5.
	 */
	Upper UMETA(DisplayName = "Upper"),

	/**
	 * Two in each of the ten gap columns, from the audience's left, lower before upper: projectors 6 to 25.
	 */
	Gaps UMETA(DisplayName = "Gaps"),
};
