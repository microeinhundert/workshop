#pragma once

#include "CoreMinimal.h"

#include "PerihelionLaserBank.h"
#include "PerihelionLaserParameters.h"
#include "PerihelionSelection.h"

#include "PerihelionLaser.generated.h"

/**
 * Which laser projectors to program and with what: one entry of `FPerihelionLasers`. A projector is named by its index;
 * where a bank or a gap is set, they name the projectors instead: a bank every projector of the bank, a gap column the
 * two projectors in it. Remote Control refuses an index outside 0 to 25, a gap outside 0 to 9 and a gap with another
 * bank than `Gaps`.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionLaser
{
	GENERATED_BODY()

	/**
	 * The projector's index, 0 to 25, its place in `RigLayout::LaserProjectors()`: the low pair, the wing pair and the
	 * upper pair, each left before right, then the gap columns' from the audience's left, lower before upper. Read only
	 * where neither the bank nor the gap is set; Remote Control's guard refuses an entry that gives none of the three,
	 * which would program projector 0 by this field's default, and one that gives it beside a bank or a gap.
	 */
	UPROPERTY()
	int32 Index = 0;

	/**
	 * The projectors' bank.
	 */
	UPROPERTY()
	TOptional<EPerihelionLaserBank> Bank;

	/**
	 * The gap column, 0 to 9 from the audience's left, whose two projectors the entry names.
	 */
	UPROPERTY()
	TOptional<int32> Gap;

	/**
	 * Which of the projectors named it programs, and the place each has in a spread or a phaser.
	 */
	UPROPERTY()
	FPerihelionSelection Selection;

	/**
	 * What to program on the projectors named.
	 */
	UPROPERTY()
	FPerihelionLaserParameters Parameters;
};
