#pragma once

#include "CoreMinimal.h"

#include "PerihelionChannel.generated.h"

/**
 * A part of the show that the programmer can hold values on and release on its own.
 */
UENUM(BlueprintType)
enum class EPerihelionChannel : uint8
{
	/**
	 * The show's state beside the rig (`SetShow`): the clock, the palette, the cue, the screens, the effects and the
	 * baffles.
	 */
	Show UMETA(DisplayName = "Show"),

	/**
	 * The fixtures (`SetFixtures`).
	 */
	Fixtures UMETA(DisplayName = "Fixtures"),

	/**
	 * The rails and flown battens (`SetTrusses`).
	 */
	Trusses UMETA(DisplayName = "Trusses"),

	/**
	 * The laser projectors (`SetLasers`).
	 */
	Lasers UMETA(DisplayName = "Lasers"),

	/**
	 * The strobe field under the roof (`SetStrobes`).
	 */
	Strobes UMETA(DisplayName = "Strobes"),

	/**
	 * The pixel lines under the roof (`SetPixelLines`).
	 */
	PixelLines UMETA(DisplayName = "PixelLines"),

	/**
	 * What the LED panels show (`SetScreens`). The show's own looks, graphics and levels of the screens are the show's.
	 */
	Screens UMETA(DisplayName = "Screens"),
};
