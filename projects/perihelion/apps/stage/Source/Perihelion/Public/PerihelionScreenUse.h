#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenCrossing.h"
#include "PerihelionScreenFit.h"
#include "PerihelionScreenFrame.h"
#include "PerihelionScreenLayer.h"
#include "PerihelionScreenOverride.h"
#include "PerihelionScreenSurfaces.h"
#include "PerihelionSelection.h"

#include "PerihelionScreenUse.generated.h"

/**
 * One picture on some of the LED panels: a screen preset or layers of its own, and how the panels show it. Remote
 * Control refuses one that gives both or neither.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenUse
{
	GENERATED_BODY()

	/**
	 * The group of panels it covers.
	 */
	UPROPERTY()
	EPerihelionScreenSurfaces Surfaces = EPerihelionScreenSurfaces::All;

	/**
	 * Which of the group's panels it covers, and the place each has in the spread of the phase. Remote Control refuses
	 * a mirrored pan or tilt, which a panel does not have.
	 */
	UPROPERTY()
	FPerihelionSelection Selection;

	/**
	 * The screen preset it shows, one the desk holds, which it follows. Empty where it has layers of its own.
	 */
	UPROPERTY()
	FString Preset;

	/**
	 * The layers it shows in place of a preset's, the lowest first: one to four. Empty where it shows a preset.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenLayer> Layers;

	/**
	 * What it changes in the layers it shows, at most one for each name and 16 in all.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenOverride> Overrides;

	/**
	 * What its picture is laid out in.
	 */
	UPROPERTY()
	EPerihelionScreenFrame Frame = EPerihelionScreenFrame::Canvas;

	/**
	 * How the picture stands in that.
	 */
	UPROPERTY()
	EPerihelionScreenFit Fit = EPerihelionScreenFit::Fill;

	/**
	 * How far the last panel of the selection runs behind the first in every cycle, degrees, the others spread between
	 * them as a phaser's phases are (`FPerihelionPhaser::Phases`).
	 */
	UPROPERTY()
	double PhaseAcross = 0.0;

	/**
	 * Whether the backs of the flown battens show the picture the right way round for whoever stands behind them;
	 * otherwise they show it as if the panel were clear.
	 */
	UPROPERTY()
	bool bIsBackFlipped = true;

	/**
	 * Whether every cycle starts on the show's clock again. Otherwise a layer carries on from where its cycle was,
	 * where the panels showed the same preset or layers of a use's own, and in them one of its name and generator.
	 */
	UPROPERTY()
	bool bIsResynced = false;

	/**
	 * How it comes in over what the panels showed before.
	 */
	UPROPERTY()
	FPerihelionScreenCrossing Crossing;

	/**
	 * Whether two uses are the same, field for field.
	 */
	bool operator==(const FPerihelionScreenUse& Other) const = default;
};
