#pragma once

#include "CoreMinimal.h"

#include "PerihelionNumbers.h"
#include "PerihelionScreenDrawOrder.h"
#include "PerihelionScreenEffect.h"
#include "PerihelionScreenReveal.h"

#include "PerihelionScreenMask.generated.h"

/**
 * A drawing that masks one layer of the screens' content: the layer shows where the drawing covers what lies beneath,
 * whatever colours the drawing has. The mask lies in the frame by itself, so the layer's own place and effects leave it
 * where it is. Its fields are those of a layer that shows a drawing, and its cycle is the layer's. Every field but the
 * drawing may be left out.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenMask
{
	GENERATED_BODY()

	/**
	 * The drawing, one the desk holds, which the mask follows. A layer's mask names one. An override's may leave it
	 * out, to change the mask the layer has.
	 */
	UPROPERTY()
	FString Drawing;

	/**
	 * Whether the layer shows where the drawing is not.
	 */
	UPROPERTY()
	TOptional<bool> bIsInverted;

	/**
	 * How strongly it masks, 0 to 1: at 0 the layer shows whole.
	 */
	UPROPERTY()
	FPerihelionNumbers Level;

	/**
	 * Where its centre lies across, -4 to 4.
	 */
	UPROPERTY()
	FPerihelionNumbers PositionAcross;

	/**
	 * Where its centre lies up, -4 to 4.
	 */
	UPROPERTY()
	FPerihelionNumbers PositionUp;

	/**
	 * How large it is, 0.05 to 20, 1 as drawn.
	 */
	UPROPERTY()
	FPerihelionNumbers Scale;

	/**
	 * How much wider than high it is drawn, 0.1 to 10.
	 */
	UPROPERTY()
	FPerihelionNumbers Stretch;

	/**
	 * How far it is turned, degrees, counter-clockwise, -3600 to 3600.
	 */
	UPROPERTY()
	FPerihelionNumbers Rotation;

	/**
	 * Its effects, in the order they work: four at most, each of a kind that moves the drawing or repeats it. The others
	 * work on colours or light, and a mask has neither.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenEffect> Effects;

	/**
	 * How much of each of its lines is drawn, from the line's start, 0 to 1. An outline is a line too.
	 */
	UPROPERTY()
	FPerihelionNumbers Draw;

	/**
	 * In which order the lines are drawn.
	 */
	UPROPERTY()
	TOptional<EPerihelionScreenDrawOrder> DrawOrder;

	/**
	 * How long the drawn part of each line is, 0 to 1: below 1 it runs along the line once in the layer's cycle.
	 */
	UPROPERTY()
	FPerihelionNumbers Trace;

	/**
	 * How wide the edge of each surface is drawn, LEDs, 0 to 20.
	 */
	UPROPERTY()
	FPerihelionNumbers Outline;

	/**
	 * How strongly the surfaces mask, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionNumbers Fill;

	/**
	 * How much of the drawing is uncovered, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionNumbers Reveal;

	/**
	 * How it is uncovered.
	 */
	UPROPERTY()
	TOptional<EPerihelionScreenReveal> RevealKind;

	/**
	 * Where the edge that uncovers it moves, degrees, counter-clockwise from the right, -360 to 360.
	 */
	UPROPERTY()
	FPerihelionNumbers RevealAngle;

	/**
	 * Whether two masks are the same, field for field.
	 */
	bool operator==(const FPerihelionScreenMask& Other) const = default;
};
