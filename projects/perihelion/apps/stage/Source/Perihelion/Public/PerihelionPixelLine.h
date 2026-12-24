#pragma once

#include "CoreMinimal.h"

#include "PerihelionPixelLineParameters.h"

#include "PerihelionPixelLine.generated.h"

/**
 * Which stretch of which pixel line to program and with what: one entry of `FPerihelionPixelLines`. A stretch is a
 * number of whole tubes, each a metre long: those whose middles lie between its two ends.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionPixelLine
{
	GENERATED_BODY()

	/**
	 * The line, 0 at house left to 6 at house right; every line where it is left out.
	 */
	UPROPERTY()
	TOptional<int32> Line;

	/**
	 * Where the stretch begins, metres from the lines' end over the stage, 0 to 87; there where it is left out.
	 */
	UPROPERTY()
	TOptional<double> From;

	/**
	 * Where it ends, metres from the same end, 0 to 87; the lines' end at the back of the hall where it is left out.
	 */
	UPROPERTY()
	TOptional<double> To;

	/**
	 * What to program on it.
	 */
	UPROPERTY()
	FPerihelionPixelLineParameters Parameters;
};
