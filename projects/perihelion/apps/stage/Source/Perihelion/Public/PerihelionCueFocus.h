#pragma once

#include "CoreMinimal.h"

#include "PerihelionCueFocus.generated.h"

/**
 * How an answer cue refocuses the stage's heads: `ECueFocus`.
 */
UENUM(BlueprintType)
enum class EPerihelionCueFocus : uint8
{
	/**
	 * Every stage head opens toward the audience in a wave that runs out from the centre.
	 */
	Open UMETA(DisplayName = "Open"),

	/**
	 * The stage heads cross over the centre, swinging side to side.
	 */
	Cross UMETA(DisplayName = "Cross"),

	/**
	 * The heads keep their focus; the rails swell and the flown banks ripple out from the centre.
	 */
	Halo UMETA(DisplayName = "Halo"),

	/**
	 * The heads keep their focus; the flown banks relay the light from bank to bank.
	 */
	Relay UMETA(DisplayName = "Relay"),

	/**
	 * The stage heads cut in narrow blades that swing across together.
	 */
	Blade UMETA(DisplayName = "Blade"),

	/**
	 * Every stage head closes on one point 9 m over the pit, circling toward the audience and back.
	 */
	Iris UMETA(DisplayName = "Iris"),
};
