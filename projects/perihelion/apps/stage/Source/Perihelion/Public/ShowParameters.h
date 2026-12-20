#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

class UMaterialParameterCollectionInstance;
class UPrimitiveComponent;
class UWorld;

/**
 * The fields of the show's parameter collection (`MPC_Show`): the show state every material reads, through the inputs the Generator gives its custom expressions as the struct `Show` of
 * `Shaders/ShowState.ush`, which declares the same names. The stage actor writes them from the frame's `FShowState` each frame.
 */
namespace Perihelion::ShowParameters
{
	/** The show time, seconds, 0 to 90 (`FShowClock::Seconds`): the clock of every animated material, the dust's drift included. */
	inline constexpr const TCHAR* Time = TEXT("Time");

	/** The beat with its fraction, 0 to 192 (`FShowClock::Beat`). */
	inline constexpr const TCHAR* Beat = TEXT("Beat");

	/** The kick's envelope, 0 to 1: 1 on each beat, falling toward 0 until the next (`FShowClock::Pulse`). */
	inline constexpr const TCHAR* Pulse = TEXT("Pulse");

	/** The beats into the phrase, 0 to 16; the answer cue runs from beat 8 (`FShowClock::PhraseBeat`). */
	inline constexpr const TCHAR* PhraseBeat = TEXT("PhraseBeat");

	/** The act, 0 to 5, a whole number (`FShowClock::Act`). */
	inline constexpr const TCHAR* Act = TEXT("Act");

	/** How far the phrase's answer cue has taken over, 0 to 1 (`FCueState::Level`). */
	inline constexpr const TCHAR* CueLevel = TEXT("CueLevel");

	/** The LED wall's look for the act, 0 to 5, an `EScreenLook` (`FScreenState::Look`). */
	inline constexpr const TCHAR* ScreenLook = TEXT("ScreenLook");

	/** The LED wall's graphic during the answer cue, 0 to 5, an `EScreenMotif` (`FScreenState::Motif`). */
	inline constexpr const TCHAR* ScreenMotif = TEXT("ScreenMotif");

	/** How strongly the motif shows, 0 to 1 (`FScreenState::MotifLevel`). */
	inline constexpr const TCHAR* MotifLevel = TEXT("MotifLevel");

	/** The level the look falls to under the motif, 0 to 1 (`FScreenState::BackdropLevel`); 1 when no cue runs. */
	inline constexpr const TCHAR* BackdropLevel = TEXT("BackdropLevel");

	/** The fireballs' brightness, 0 to 1 (`FEffectsState::FlameLevel`). */
	inline constexpr const TCHAR* FlameLevel = TEXT("FlameLevel");

	/** The seconds since the flames fired, 0 to 1.9 while they burn (`FEffectsState::Flames`), `FlameAgeWhenOut` while they do not. */
	inline constexpr const TCHAR* FlameAge = TEXT("FlameAge");

	/** 1 while the solo view shows its own set, 0 otherwise (`FShowState::bIsSolo`). */
	inline constexpr const TCHAR* Solo = TEXT("Solo");

	/**
	 * The LED wall's master level, 0 to 1 of its panels' rated full white (`ScreenLuminance::LedWall`), which the desk sets as a real wall's processor sets its brightness: no field of the show
	 * state writes it, so `Push` leaves it as it is and `SetWallLevel` writes it.
	 */
	inline constexpr const TCHAR* WallLevel = TEXT("WallLevel");

	/** The act's key colour, linear (`FShowPalette::Primary`). */
	inline constexpr const TCHAR* Primary = TEXT("Primary");

	/** The act's accent colour, linear (`FShowPalette::Secondary`). */
	inline constexpr const TCHAR* Secondary = TEXT("Secondary");

	/** The scalar fields, in the order the collection holds them. */
	inline constexpr const TCHAR* Scalars[] = {Time, Beat, Pulse, PhraseBeat, Act, CueLevel, ScreenLook, ScreenMotif, MotifLevel, BackdropLevel, FlameLevel, FlameAge, Solo, WallLevel};

	/** The scalar fields the desk sets rather than the show state: the last of `Scalars`. */
	inline constexpr int32 DeskScalarCount = 1;

	/** The vector fields, in the order the collection holds them. */
	inline constexpr const TCHAR* Vectors[] = {Primary, Secondary};

	/** The flame age while the flames do not burn: negative, so a material tests `FlameAge >= 0` (`PerihelionFlameAgeWhenOut` in `ShowState.ush`). */
	inline constexpr double FlameAgeWhenOut = -1.0;

	/**
	 * The wall's master level at the show: 12% of its panels' outdoor-rated white, 600 nits, where a video operator sets a wall against a rig of flagship heads in haze, its picture readable and
	 * saturated on camera while the beams still read in front of it, and dim enough not to wash out the performers.
	 */
	inline constexpr double WallLevelIndoors = 0.12;

	/** A field's value before the first frame: 1 for the backdrop level, `FlameAgeWhenOut` for the flame age, `WallLevelIndoors` for the wall's level, 0 for the others. */
	PERIHELION_API float DefaultScalar(const TCHAR* Field);

	/** The world's instance of the show's parameter collection, to find once and keep; null, with an error naming the asset, where the Generator has not written the collection. */
	PERIHELION_API UMaterialParameterCollectionInstance* FindCollection(UWorld& World);

	/** Writes a show state into an instance of the show's parameter collection, every field but the desk's, by field names made once, so a frame's push makes no name and looks up no asset. */
	PERIHELION_API void Push(UMaterialParameterCollectionInstance& Collection, const FShowState& State);

	/** Sets the LED wall's master level, clamped to 0 to 1 of its rated white. */
	PERIHELION_API void SetWallLevel(UMaterialParameterCollectionInstance& Collection, float Level);

	/**
	 * Has Lumen capture a screen's light again, so the hall's bounce follows the content the frame moved rather than trailing it by seconds; a screen's part calls it for each of its components
	 * with a frame that moved the show. Does nothing for a component off the scene, or while `r.Perihelion.Screens.LumenRecapture` is 0.
	 */
	PERIHELION_API void RecaptureLight(UPrimitiveComponent& Screen);

	/** The shader names of the screens' looks and motifs (`EScreenLook`, `EScreenMotif`) with their values, which the materials' HLSL compares the show's fields with. */
	PERIHELION_API TConstArrayView<TPair<FString, int32>> ShaderDefines();
}
