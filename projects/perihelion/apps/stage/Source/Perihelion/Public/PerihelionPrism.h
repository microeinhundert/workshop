#pragma once

#include "CoreMinimal.h"

#include "PerihelionPrism.generated.h"

/**
 * Which prism sits in a moving head's beam: `EPrism` (`ShowFrame.h`).
 */
UENUM(BlueprintType)
enum class EPerihelionPrism : uint8
{
	/**
	 * No prism.
	 */
	None UMETA(DisplayName = "None"),

	/**
	 * Three images around the axis.
	 */
	Circular UMETA(DisplayName = "Circular"),

	/**
	 * Images in a row.
	 */
	Linear UMETA(DisplayName = "Linear"),
};
