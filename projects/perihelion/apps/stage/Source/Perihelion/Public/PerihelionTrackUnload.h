#pragma once

#include "CoreMinimal.h"

#include "PerihelionTrackUnload.generated.h"

/**
 * The end of the track the show is played to: the command of `APerihelionStage::UnloadTrack`. The stage
 * goes back to its built-in show, and lets go of a track that is still being fetched. It carries nothing.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionTrackUnload
{
	GENERATED_BODY()
};
