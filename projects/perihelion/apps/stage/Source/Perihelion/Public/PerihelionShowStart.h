#pragma once

#include "CoreMinimal.h"

#include "PerihelionShowStart.generated.h"

/**
 * How the show starts from its beginning: the command of `APerihelionStage::StartShow`. The show plays from its first
 * beat at the rate the transport has, whatever it did before, and the opening plays before that beat unless it is asked
 * for none. No other command leads into the opening.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionShowStart
{
	GENERATED_BODY()

	/**
	 * Whether the opening plays before the show's first beat.
	 */
	UPROPERTY()
	bool bHasOpening = true;

	/**
	 * Whose name the opening shows on the LED wall, as it is written there: 1 to 120 characters, a letter and its
	 * marks counted as the one Unicode has for them, with something to see among them. Without one, the wall shows the
	 * stage's own name.
	 */
	UPROPERTY()
	TOptional<FString> Artist;

	/**
	 * The ID of the announcement that goes with the opening, 64 small hexadecimal digits, by which the Launcher serves
	 * its two sounds. It is never a path or an address.
	 */
	UPROPERTY()
	TOptional<FString> Announcement;
};
