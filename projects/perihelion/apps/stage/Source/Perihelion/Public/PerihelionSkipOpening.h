#pragma once

#include "CoreMinimal.h"

#include "PerihelionSkipOpening.generated.h"

/**
 * The end of an opening that plays: the command of `APerihelionStage::SkipOpening`. The show's first beat comes within
 * a second; an opening that stands ends on that beat, standing. In the show it changes nothing. It carries nothing.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionSkipOpening
{
	GENERATED_BODY()
};
