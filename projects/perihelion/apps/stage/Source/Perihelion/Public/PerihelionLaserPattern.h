#pragma once

#include "CoreMinimal.h"

#include "PerihelionLaserPattern.generated.h"

/**
 * The figure a laser projector's scanners draw, in the box its look places in the scan field: `ELaserPattern`
 * (`ShowFrame.h`).
 */
UENUM(BlueprintType)
enum class EPerihelionLaserPattern : uint8
{
	/**
	 * A line across the box: scanned whole a sheet of light, bent into a wave where the box has a height; drawn as
	 * beams a fan.
	 */
	Line UMETA(DisplayName = "Line"),

	/**
	 * The ellipse that fills the box: scanned whole a tunnel, drawn as beams a cone of them.
	 */
	Circle UMETA(DisplayName = "Circle"),
};
