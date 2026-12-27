#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenFrame.generated.h"

/**
 * What a use's picture is laid out in: `EScreenFrame`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenFrame : uint8
{
	/**
	 * One picture for all: its frame is the main wall and its wings, and each panel is a window onto it where it hangs.
	 */
	Canvas,

	/**
	 * A picture for each panel, whose frame is the panel.
	 */
	Panel,
};
