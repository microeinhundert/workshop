#pragma once

#include "CoreMinimal.h"

#include "Views.h"

#include "PerihelionViewCommand.generated.h"

/**
 * Where a person watches the stage from: the command of `APerihelionStage::SetView`. A view is the watcher's choice, so
 * the built-in show never changes it. Remote Control refuses a command with a value outside its range; the turn takes
 * any finite value.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionViewCommand
{
	GENERATED_BODY()

	/**
	 * The view; Solo shows the solo set alone, in its own colours and without the main show's acts, cues and pyro.
	 */
	UPROPERTY()
	EPerihelionView View = EPerihelionView::Floor;

	/**
	 * The turn added to the view's own, degrees about the vertical; positive turns to the left. Any value.
	 */
	UPROPERTY()
	double Yaw = 0.0;

	/**
	 * The tilt added to the view's own, degrees, -75 to 70; positive looks up.
	 */
	UPROPERTY()
	double Pitch = 0.0;

	/**
	 * The zoom, 1 to 7: it multiplies the lens's focal length, so 2 shows half the height of the view.
	 */
	UPROPERTY()
	double Zoom = 1.0;
};
