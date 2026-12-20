#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

class UWorld;

/**
 * The fields of the show's parameter collection (`MPC_Show`): the original's shared uniforms (line 16), which every material reads through the inputs the Generator gives its custom
 * expressions, and the function that writes a show state into them each frame.
 */
namespace Perihelion::ShowParameters
{
	/** The show time, seconds (`t`). */
	inline constexpr const TCHAR* Time = TEXT("Time");

	/** The beat (`beat`). */
	inline constexpr const TCHAR* Beat = TEXT("Beat");

	/** The kick (`hit`). */
	inline constexpr const TCHAR* Hit = TEXT("Hit");

	/** The pyro's fireball level (`fire`). */
	inline constexpr const TCHAR* Fire = TEXT("Fire");

	/** The act, 0 to 5 (`act`). */
	inline constexpr const TCHAR* Act = TEXT("Act");

	/** The cue's mix (`cueMix`). */
	inline constexpr const TCHAR* CueMix = TEXT("CueMix");

	/** The cue's LED motif (`cueLook`). */
	inline constexpr const TCHAR* CueLook = TEXT("CueLook");

	/** The cue's backdrop gain (`cueDim`). */
	inline constexpr const TCHAR* CueDim = TEXT("CueDim");

	/** The pyro's age, seconds (`age`). */
	inline constexpr const TCHAR* PyroAge = TEXT("PyroAge");

	/** The dust's drift time: the show time, so the dust is deterministic (the original's `airTime` follows the wall clock). */
	inline constexpr const TCHAR* AirTime = TEXT("AirTime");

	/** 1 while the solo view isolates its set, 0 otherwise. */
	inline constexpr const TCHAR* Isolated = TEXT("Isolated");

	/** The act's first palette colour (`ice`), linear. */
	inline constexpr const TCHAR* Ice = TEXT("Ice");

	/** The act's second palette colour (`vio`), linear. */
	inline constexpr const TCHAR* Violet = TEXT("Violet");

	/** The scalar fields, in the order the collection holds them. */
	inline constexpr const TCHAR* Scalars[] = {Time, Beat, Hit, Fire, Act, CueMix, CueLook, CueDim, PyroAge, AirTime, Isolated};

	/** The vector fields, in the order the collection holds them. */
	inline constexpr const TCHAR* Vectors[] = {Ice, Violet};

	/** Writes a show state into the world's instance of the show's parameter collection. Fails, returning false, where the Generator has not written the collection. */
	PERIHELION_API bool PushToCollection(UWorld& World, const FShowState& State);
}
