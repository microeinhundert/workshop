#pragma once

#include "CoreMinimal.h"

#include "PerihelionColor.h"
#include "PerihelionCounts.h"
#include "PerihelionNumbers.h"
#include "PerihelionScreenBlend.h"
#include "PerihelionScreenCurve.h"
#include "PerihelionScreenDirection.h"
#include "PerihelionScreenDrawOrder.h"
#include "PerihelionScreenDrawingElement.h"
#include "PerihelionScreenDrawingPaint.h"
#include "PerihelionScreenEffect.h"
#include "PerihelionScreenMask.h"
#include "PerihelionScreenReveal.h"

#include "PerihelionScreenLayerParameters.generated.h"

/**
 * What a layer of the screens' content is drawn with: `FScreenLayer`. Every field may be left out. Lengths are in
 * picture space, whose origin is the frame's centre and whose unit is half the frame's height. A number is a value or a
 * phaser, with a swing on top of either, and one for the whole picture: Remote Control refuses several values and
 * several phases, since only a use spreads its panels, by its `PhaseAcross`.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenLayerParameters
{
	GENERATED_BODY()

	/**
	 * Its colours, the deepest first: one to five. Left out, the show's two, the secondary and then the primary.
	 */
	UPROPERTY()
	TArray<FPerihelionColor> Palette;

	/**
	 * How far its colours are moved along the palette, 0 to 1 for once round.
	 */
	UPROPERTY()
	FPerihelionNumbers PaletteShift;

	/**
	 * How many beats one cycle takes, 0.25 to 4500, or 0 for a picture that stands
	 * still. A change carries on from where the cycle is. A number that divides the
	 * show's beats, 192 in the built-in one, runs through its loop without a step.
	 */
	UPROPERTY()
	TOptional<double> Beats;

	/**
	 * How far ahead it is in its cycle, degrees, -360 to 360.
	 */
	UPROPERTY()
	FPerihelionNumbers Phase;

	/**
	 * Which way the cycle runs.
	 */
	UPROPERTY()
	TOptional<EPerihelionScreenDirection> Direction;

	/**
	 * How it runs through.
	 */
	UPROPERTY()
	TOptional<EPerihelionScreenCurve> Curve;

	/**
	 * How many forms there are, 1 to 64.
	 */
	UPROPERTY()
	FPerihelionCounts Count;

	/**
	 * How many octaves of noise, 1 to 5.
	 */
	UPROPERTY()
	FPerihelionCounts Detail;

	/**
	 * Which of the drawing's variations, 0 to 65535.
	 */
	UPROPERTY()
	TOptional<int32> Seed;

	/**
	 * The share of the places that are filled, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionNumbers Density;

	/**
	 * How thick a form is, as a share of the spacing, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionNumbers Width;

	/**
	 * How soft its edge is, as a share of its width, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionNumbers Softness;

	/**
	 * The share of its light that lies in the glow round it, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionNumbers Glow;

	/**
	 * How far noise bends the place, as a share of the spacing, 0 to 2.
	 */
	UPROPERTY()
	FPerihelionNumbers Distortion;

	/**
	 * The first parameter of the generator's own, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionNumbers First;

	/**
	 * The second.
	 */
	UPROPERTY()
	FPerihelionNumbers Second;

	/**
	 * The power its light is raised to, up to full, 0.25 to 8: above 1 only its brightest stays.
	 */
	UPROPERTY()
	FPerihelionNumbers Contrast;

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
	 * Whether its left half mirrors its right.
	 */
	UPROPERTY()
	TOptional<bool> bIsMirroredAcross;

	/**
	 * Whether its lower half mirrors its upper.
	 */
	UPROPERTY()
	TOptional<bool> bIsMirroredUp;

	/**
	 * How many times it stands side by side, 1 to 16.
	 */
	UPROPERTY()
	FPerihelionCounts RepeatAcross;

	/**
	 * How many times it stands one over another, 1 to 16.
	 */
	UPROPERTY()
	FPerihelionCounts RepeatUp;

	/**
	 * How many segments it is folded into about its centre, 2 to 24, or 0 for none.
	 */
	UPROPERTY()
	FPerihelionCounts Segments;

	/**
	 * Its effects, in the order they work: four at most.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenEffect> Effects;

	/**
	 * The drawing it shows, one the desk holds, which it follows. Only the generator
	 * `Drawing` reads this field and the ones below, and every layer of it names one.
	 */
	UPROPERTY()
	FString Drawing;

	/**
	 * Which colours the drawing has. Left out, a drawing of one colour,
	 * as a logo in black is, has the palette's and any other its own.
	 */
	UPROPERTY()
	TOptional<EPerihelionScreenDrawingPaint> Paint;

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
	 * How long the lit part of each line is, 0 to 1: below 1 it runs along the line once in the layer's cycle.
	 */
	UPROPERTY()
	FPerihelionNumbers Trace;

	/**
	 * How wide the edge of each surface is drawn, LEDs, 0 to 20.
	 */
	UPROPERTY()
	FPerihelionNumbers Outline;

	/**
	 * How strongly the surfaces show, 0 to 1.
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
	 * What it changes on single elements of the drawing: 32 at most.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenDrawingElement> Elements;

	/**
	 * The drawing that masks it, whatever its generator, after its own effects: where the drawing is not, what lies
	 * beneath the layer stays as it is. Left out, it has none.
	 */
	UPROPERTY()
	FPerihelionScreenMask Mask;

	/**
	 * How it goes over what lies beneath: added, where left out.
	 */
	UPROPERTY()
	TOptional<EPerihelionScreenBlend> Blend;

	/**
	 * How strongly it shows, 0 to 1; at 0 it costs nothing.
	 */
	UPROPERTY()
	FPerihelionNumbers Level;

	/**
	 * Whether two sets of parameters are the same, field for field.
	 */
	bool operator==(const FPerihelionScreenLayerParameters& Other) const = default;
};
