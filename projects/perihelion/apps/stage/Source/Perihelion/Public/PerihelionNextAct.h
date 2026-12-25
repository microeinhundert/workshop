#pragma once

#include "CoreMinimal.h"

#include "PerihelionNextAct.generated.h"

/**
 * A jump to the next act: the command of `APerihelionStage::NextAct`. It moves the transport to 1.25 s into the next
 * act (each act lasts 15 s, the last is followed by the first) and keeps it playing or held as it was. It carries
 * nothing: the jump is always one act on.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionNextAct
{
	GENERATED_BODY()
};
