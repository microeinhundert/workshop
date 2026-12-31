#pragma once

#include "CoreMinimal.h"

#include "PerihelionTrackLoad.generated.h"

/**
 * Which track the show is played to, and by which score: the command of `APerihelionStage::LoadTrack`. The stage
 * fetches the files by their IDs from who started it and plays them once all are there: the show then lasts as
 * long as the track, and whether it plays is the transport's to say. Where one cannot be had, what plays goes on.
 * What is loaded already is not fetched again, so another score comes in while the sound of its track plays on.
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
	 * The ID of its music, the SHA-256 of that document: a score needs it, and without one the state repeats it.
	 */
	UPROPERTY()
	TOptional<FString> Music;

	/**
	 * The ID of the score, the SHA-256 of that document; without one the built-in show plays.
	 */
	UPROPERTY()
	TOptional<FString> Score;
};
