#pragma once

#include "CoreMinimal.h"

#include "PerihelionRelease.generated.h"

/** Where a channel's values come from, as a lighting desk tells it. */
UENUM(BlueprintType)
enum class EPerihelionControlSource : uint8
{
	/** The built-in score plays the channel untouched. */
	Playback UMETA(DisplayName = "Playback"),

	/** The programmer holds values on the channel, which override playback parameter by parameter until they are released. */
	Programmer UMETA(DisplayName = "Programmer"),
};

/** A part of the show that the programmer can hold values on and release on its own. */
UENUM(BlueprintType)
enum class EPerihelionChannel : uint8
{
	/** The show's global parameters (`SetShow`): act, cue, palette, master, pyro and CO2. */
	Show UMETA(DisplayName = "Show"),

	/** The fixtures (`SetFixtures`). */
	Fixtures UMETA(DisplayName = "Fixtures"),

	/** The laser banks (`SetLasers`). */
	Lasers UMETA(DisplayName = "Lasers"),
};

/**
 * Which channels to release: the command of `APerihelionStage::Release`. Releasing a channel clears every value the programmer holds on it, and playback takes the channel over again from the
 * transport's moment. Values stay in the programmer until they are released, however long the Director is silent.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionRelease
{
	GENERATED_BODY()

	/** The channels to release; empty releases every channel. */
	UPROPERTY()
	TArray<EPerihelionChannel> Channels;
};
