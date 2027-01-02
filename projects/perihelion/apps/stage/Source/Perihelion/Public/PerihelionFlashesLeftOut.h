#pragma once

#include "CoreMinimal.h"

#include "PerihelionFlashesLeftOut.generated.h"

/**
 * Flashes of a score that the limit on flicker leaves out for the same reason.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFlashesOfClips
{
	GENERATED_BODY()

	/**
	 * The IDs of the clips that flash, the one that gives the most light first: several where
	 * they flash at the same moment, or where one light would not flash without each of them.
	 */
	UPROPERTY()
	TArray<FString> Clips;

	/**
	 * The IDs of the other clips whose flashes these come too
	 * soon after; empty where a clip flashes too often by itself.
	 */
	UPROPERTY()
	TArray<FString> TooSoonAfter;

	/**
	 * The beat of the show each of them would have begun on, in the order of time: for a light that is switched on
	 * or that answers a sound the first step of the desk from there on, which is up to 1/44 s later.
	 */
	UPROPERTY()
	TArray<double> Beats;
};

/**
 * Which flashes of the score that plays the limit on flicker leaves out, as
 * `APerihelionStage::GetFlashesLeftOut` answers: those of the whole score played
 * through from its start, with nothing programmed over it and its flashes not softened.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFlashesLeftOut
{
	GENERATED_BODY()

	/**
	 * The ID of the score; empty while the built-in show plays, which keeps to the limit.
	 */
	UPROPERTY()
	FString Score;

	/**
	 * Whether the stage still loads a score or looks it over. Until it has, it names none.
	 */
	UPROPERTY()
	bool bIsLooking = false;

	/**
	 * The flashes, by the clips they are of, in the order of the first of each. Empty where every flash plays.
	 */
	UPROPERTY()
	TArray<FPerihelionFlashesOfClips> Flashes;
};
