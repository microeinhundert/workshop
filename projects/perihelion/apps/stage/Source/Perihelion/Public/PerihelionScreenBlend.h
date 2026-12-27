#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenBlend.generated.h"

/**
 * How a layer's light goes over what lies beneath it: `EScreenBlend`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenBlend : uint8
{
	/**
	 * Added to it.
	 */
	Add,

	/**
	 * In its place.
	 */
	Normal,

	/**
	 * The brighter of the two.
	 */
	Max,

	/**
	 * Taken from it.
	 */
	Subtract,

	/**
	 * As a filter before it.
	 */
	Multiply,

	/**
	 * Added, and held below full.
	 */
	Screen,

	/**
	 * What lies beneath shows where the layer is light.
	 */
	Mask,
};
