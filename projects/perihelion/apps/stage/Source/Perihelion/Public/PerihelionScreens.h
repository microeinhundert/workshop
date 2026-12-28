#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenUse.h"

#include "PerihelionScreens.generated.h"

/**
 * What to program on some or all LED panels: the command of `APerihelionStage::SetScreens`. A panel shows the latest
 * use that covers it, and the show's own picture where none does; a use whose every panel later ones cover is gone once
 * those have come in. An empty list or name counts as left out, so a use as the state reports it can be sent back. A
 * stack draws 24 pictures a texel at most, with the use's overrides on it: one for each layer, times its echoes, times
 * three where a split or a glitch parts its colours, times three where it is posterised. A layer that shows a drawing
 * counts for as many as that takes to draw, more the more of its lines and areas lie close together and the more a warp
 * or a twirl bends them.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreens
{
	GENERATED_BODY()

	/**
	 * The uses, a later one over an earlier where they cover the same panel: as many as there are panels at most, 39.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenUse> Uses;
};
