#pragma once

#include "CoreMinimal.h"

#include "PerihelionTrackLoad.generated.h"

/**
 * Which track the show is played to: the command of `APerihelionStage::LoadTrack`. The stage fetches its sound
 * by its ID from who started it and plays the show to it once it is there: the show then lasts as long as the
 * track, and whether it plays is the transport's to say. Where the track cannot be had, what plays goes on.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionTrackLoad
{
	GENERATED_BODY()

	/**
	 * The ID of the track, the SHA-256 of its sound in 64 small hexadecimal digits. It is never a path or an address.
	 */
	UPROPERTY()
	FString Track;

	/**
	 * The ID of its music, the SHA-256 of that document, which the state repeats.
	 */
	UPROPERTY()
	TOptional<FString> Music;
};
