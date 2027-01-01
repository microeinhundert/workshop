#pragma once

#include "CoreMinimal.h"

#include "PerihelionShowTrack.h"

#include "PerihelionShowLoad.generated.h"

/**
 * Which tracks the show is played to, one after the other: the command of `APerihelionStage::LoadShow`. The stage reads
 * how long every one of them is before it takes the list, all or nothing, and says why where it does not. It is the
 * whole list each time. Where the track that plays is in it, that plays on, and what comes after it is replaced;
 * otherwise the first track comes in where the show stands. Two tracks are held at most, the present and the next.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionShowLoad
{
	GENERATED_BODY()

	/**
	 * The tracks in the order they are played, 1 to 100. Together with their pauses they last 5,400 s at most.
	 */
	UPROPERTY()
	TArray<FPerihelionShowTrack> Tracks;
};
