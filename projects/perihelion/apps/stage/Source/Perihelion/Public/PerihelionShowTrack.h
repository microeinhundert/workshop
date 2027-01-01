#pragma once

#include "CoreMinimal.h"

#include "PerihelionShowTrack.generated.h"

/**
 * One track of a show to several (`FPerihelionShowLoad`), with the score over it and the pause after it.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionShowTrack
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

	/**
	 * How long the stage is dark and silent after the track before the next one starts, seconds; without one the
	 * next starts exactly where this one ends. After the last of the list nothing waits for it.
	 */
	UPROPERTY()
	TOptional<double> PauseSeconds;
};
