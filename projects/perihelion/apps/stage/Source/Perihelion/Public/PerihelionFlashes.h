#pragma once

#include "CoreMinimal.h"

#include "PerihelionFlashes.generated.h"

/**
 * How the stage treats its viewer's eyes: the command of `APerihelionStage::SetFlashes`. A field left out stays as it
 * is. Whatever it says, the limit on flicker holds (`FPerihelionStageState::MostFlashesASecond`).
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionFlashes
{
	GENERATED_BODY()

	/**
	 * Whether the stage softens its flashes: the strobes, the heads that strobe and the lights that strike swell to a
	 * glow and fade where they would flash, and everything else of the show stays as it is. The stage keeps the choice
	 * from one session to the next.
	 */
	UPROPERTY()
	TOptional<bool> bAreSoftened;

	/**
	 * Whether the viewer has been warned of the show's flashes. `true` takes the stage's own warning down and lets the
	 * show that waited for it play; `false` warns the next viewer: the show stops where it is until that is answered.
	 * Flashes are softened as long as it is `false`.
	 */
	UPROPERTY()
	TOptional<bool> bIsWarningGiven;
};
