#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenMotif.generated.h"

/**
 * The LED wall's graphic during an answer cue, drawn over the act's look: `EScreenMotif`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenMotif : uint8
{
	/**
	 * Vertical lines wiping out from the centre.
	 */
	Wipe UMETA(DisplayName = "Wipe"),

	/**
	 * A diamond opening and closing.
	 */
	Diamond UMETA(DisplayName = "Diamond"),

	/**
	 * A ring rippling out and back.
	 */
	Ripple UMETA(DisplayName = "Ripple"),

	/**
	 * A sine wave travelling across.
	 */
	Wave UMETA(DisplayName = "Wave"),

	/**
	 * Diagonal stripes sliding across.
	 */
	Diagonals UMETA(DisplayName = "Diagonals"),

	/**
	 * A rectangle growing from the centre.
	 */
	Box UMETA(DisplayName = "Box"),
};
