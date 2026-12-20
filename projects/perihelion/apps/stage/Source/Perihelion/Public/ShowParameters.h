#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

class UWorld;

/**
 * The fields of the show's parameter collection (`MPC_Show`): the show's global state at one moment, which every material may read, and the function that writes a show state into them each
 * frame.
 */
namespace Perihelion::ShowParameters
{
	/** The show time, seconds. */
	inline constexpr const TCHAR* Time = TEXT("Time");

	/** The beat. */
	inline constexpr const TCHAR* Beat = TEXT("Beat");

	/** The kick: 1 on each beat, decaying through it. */
	inline constexpr const TCHAR* Hit = TEXT("Hit");

	/** The pyro's fireball level, 0 to 1. */
	inline constexpr const TCHAR* Fire = TEXT("Fire");

	/** The act, 0 to 5. */
	inline constexpr const TCHAR* Act = TEXT("Act");

	/** How far the current cue has faded in, 0 to 1. */
	inline constexpr const TCHAR* CueMix = TEXT("CueMix");

	/** The motif the cue puts on the LED wall. */
	inline constexpr const TCHAR* CueLook = TEXT("CueLook");

	/** The cue's backdrop level. */
	inline constexpr const TCHAR* CueDim = TEXT("CueDim");

	/** The time since the pyro last fired, seconds. */
	inline constexpr const TCHAR* PyroAge = TEXT("PyroAge");

	/** The air's drift time: the show time, so the air moves the same on every run. */
	inline constexpr const TCHAR* AirTime = TEXT("AirTime");

	/** 1 while the solo view isolates its set, 0 otherwise. */
	inline constexpr const TCHAR* Isolated = TEXT("Isolated");

	/** The act's first palette colour, linear. */
	inline constexpr const TCHAR* Ice = TEXT("Ice");

	/** The act's second palette colour, linear. */
	inline constexpr const TCHAR* Violet = TEXT("Violet");

	/** The scalar fields, in the order the collection holds them. */
	inline constexpr const TCHAR* Scalars[] = {Time, Beat, Hit, Fire, Act, CueMix, CueLook, CueDim, PyroAge, AirTime, Isolated};

	/** The vector fields, in the order the collection holds them. */
	inline constexpr const TCHAR* Vectors[] = {Ice, Violet};

	/** Writes a show state into the world's instance of the show's parameter collection. Fails, returning false, where the Generator has not written the collection. */
	PERIHELION_API bool PushToCollection(UWorld& World, const FShowState& State);
}
