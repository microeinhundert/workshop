#pragma once

#include "CoreMinimal.h"

#include "PerihelionFlashForecast.generated.h"

/**
 * What the stage knows of the flashes to come: whether the limit on flicker will leave out any of what the stage is
 * asked for, looked ahead over the five seconds after the last command that can change the room's light, as if nothing
 * else came. The limit plays at most three flashes of the room in any second and eleven in any five, and holds a light
 * that was switched on too soon until the room may brighten again; it does so whatever the forecast says.
 */
UENUM(BlueprintType)
enum class EPerihelionFlashForecast : uint8
{
	/**
	 * The stage is still looking, as it does for a moment after a command while a
	 * picture the programmer has on the LED panels moves, or a loaded score plays. The
	 * state tells what it finds, and is pushed to the clients that subscribed to it.
	 */
	Looking,

	/**
	 * Every flash passes.
	 */
	NoneHeldBack UMETA(DisplayName = "NoneHeldBack"),

	/**
	 * Some light will be held back.
	 */
	SomeHeldBack UMETA(DisplayName = "SomeHeldBack"),
};
