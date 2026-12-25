#pragma once

#include "CoreMinimal.h"

#include "PerihelionPixelLineSource.generated.h"

/**
 * What a pixel line under the roof draws: `EPixelLineSource` (`ShowFrame.h`).
 */
UENUM(BlueprintType)
enum class EPerihelionPixelLineSource : uint8
{
	/**
	 * Its colour, still.
	 */
	Plain UMETA(DisplayName = "Plain"),

	/**
	 * A wave between its two colours that travels along it.
	 */
	Wave UMETA(DisplayName = "Wave"),

	/**
	 * Stretches of its colour that run along it over its second colour.
	 */
	Runner UMETA(DisplayName = "Runner"),

	/**
	 * The screens' picture, which runs on over the whole roof.
	 */
	Screens UMETA(DisplayName = "Screens"),
};
