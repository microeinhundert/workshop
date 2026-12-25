#pragma once

#include "CoreMinimal.h"

#include "PerihelionControlSource.generated.h"

/**
 * Where a channel's values come from, as a lighting desk tells it.
 */
UENUM(BlueprintType)
enum class EPerihelionControlSource : uint8
{
	/**
	 * The built-in score plays the channel untouched.
	 */
	Playback UMETA(DisplayName = "Playback"),

	/**
	 * The programmer holds values on the channel, which override playback parameter by parameter until they are
	 * released.
	 */
	Programmer UMETA(DisplayName = "Programmer"),
};
