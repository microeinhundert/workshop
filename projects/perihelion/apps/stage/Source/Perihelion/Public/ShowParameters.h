#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

class UMaterialParameterCollection;
class UMaterialParameterCollectionInstance;
class UPrimitiveComponent;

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

	/** The kick's envelope, 0 to 1: up to 1 within a sixth of each beat, falling toward 0 until the next (`FShowClock::Pulse`). */
	inline constexpr const TCHAR* Pulse = TEXT("Pulse");

	/** The beats into the phrase, 0 to 16; the answer cue runs from beat 8 (`FShowClock::PhraseBeat`). */
	inline constexpr const TCHAR* PhraseBeat = TEXT("PhraseBeat");

	/** The act, 0 to 5, a whole number (`FShowClock::Act`). */
	inline constexpr const TCHAR* Act = TEXT("Act");

	/** How far the phrase's answer cue has taken over, 0 to 1 (`FCueState::Level`). */
	inline constexpr const TCHAR* CueLevel = TEXT("CueLevel");

	/** The LED wall's look for the act, 0 to 5, an `EScreenLook` (`FScreenState::Look`). */
	inline constexpr const TCHAR* ScreenLook = TEXT("ScreenLook");

	/**
	 * The look the wall crosses into over an act's last bar, 0 to 5, an `EScreenLook` (`FScreenState::NextLook`).
	 */
	inline constexpr const TCHAR* NextScreenLook = TEXT("NextScreenLook");

	/**
	 * How far the pictures have crossed into the next act's, 0 to 1 over an act's last bar and 0 the rest of the time (`FScreenState::ActCross`).
	 */
	inline constexpr const TCHAR* ActCross = TEXT("ActCross");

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

	/**
	 * The LED walls' master level, 0 to 1 of their panels' rated full white (`ScreenLuminance::LedWall`), which the desk sets as a real wall's processor sets its brightness
	 * (`FScreenState::WallLevel`): `Push` leaves it as it is, and the stage writes it with `SetWallLevel`.
	 */
	inline constexpr const TCHAR* WallLevel = TEXT("WallLevel");

	/**
	 * How strongly the folds of the hall's haze stand out, over their design (`StageHazeFolds` in
	 * `Shaders/StageHaze.ush`): 0 for an even haze, 1 as designed. `Push` leaves it as it is, and the air's part writes
	 * it with `SetMist`.
	 */
	inline constexpr const TCHAR* Mist = TEXT("Mist");

	/**
	 * How much haze hangs in the hall, over its design (`StageHaze::Share`), as the shafts of the heads and the lasers
	 * read it; the fog's own material has it as `StageHaze::AmountParameter`. `Push` leaves it as it is, and the air's
	 * part writes it with `SetHaze`.
	 */
	inline constexpr const TCHAR* Haze = TEXT("Haze");

	/**
	 * Whether the smoke machines have smoke in the air, 0 or 1, so that what shines through the air looks for it only
	 * then (`Shaders/StageSmoke.ush`). `Push` leaves it as it is, and the smoke's part writes it with `SetSmoke`.
	 */
	inline constexpr const TCHAR* Smoke = TEXT("Smoke");

	/** The act's key colour, linear (`FShowPalette::Primary`). */
	inline constexpr const TCHAR* Primary = TEXT("Primary");

	/** The act's accent colour, linear (`FShowPalette::Secondary`). */
	inline constexpr const TCHAR* Secondary = TEXT("Secondary");

	/**
	 * The colour of the highlights of the LED wall's picture, linear (`FScreenState::Primary`).
	 */
	inline constexpr const TCHAR* ScreenPrimary = TEXT("ScreenPrimary");

	/**
	 * The colour of its depths, linear (`FScreenState::Secondary`).
	 */
	inline constexpr const TCHAR* ScreenSecondary = TEXT("ScreenSecondary");

	/** The flame age while the flames do not burn: negative, so a material tests `FlameAge >= 0` (`PerihelionFlameAgeWhenOut` in `ShowState.ush`). */
	inline constexpr double FlameAgeWhenOut = -1.0;

	/** The scalar fields, in the order the collection holds them: code names a field by its enumerator, so a misspelt one does not compile. */
	enum class EShowScalar : uint8
	{
		Time,
		Beat,
		Pulse,
		PhraseBeat,
		Act,
		CueLevel,
		ScreenLook,
		NextScreenLook,
		ActCross,
		ScreenMotif,
		MotifLevel,
		BackdropLevel,
		FlameLevel,
		FlameAge,
		/**
		 * The walls' master level, the desk's.
		 */
		WallLevel,
		/**
		 * How strongly the mist in the air stands out, the air's part's.
		 */
		Mist,
		/**
		 * The share of the design's haze in the air, the air's part's.
		 */
		Haze,
		/**
		 * Whether there is smoke in the air, the smoke's part's.
		 */
		Smoke
	};

	/** A scalar field: its enumerator, its name as the materials read it, and its value before the first frame. */
	struct FScalarField
	{
		EShowScalar Field;
		const TCHAR* Name;
		float Default;
	};

	/**
	 * The scalar fields, each at its enumerator's place: the backdrop starts at full, the flames out, the wall at its
	 * indoor level, the mist and the haze as designed and the air without smoke.
	 */
	inline constexpr FScalarField Scalars[] = {
		{EShowScalar::Time, Time, 0.0f},
		{EShowScalar::Beat, Beat, 0.0f},
		{EShowScalar::Pulse, Pulse, 0.0f},
		{EShowScalar::PhraseBeat, PhraseBeat, 0.0f},
		{EShowScalar::Act, Act, 0.0f},
		{EShowScalar::CueLevel, CueLevel, 0.0f},
		{EShowScalar::ScreenLook, ScreenLook, 0.0f},
		{EShowScalar::NextScreenLook, NextScreenLook, 0.0f},
		{EShowScalar::ActCross, ActCross, 0.0f},
		{EShowScalar::ScreenMotif, ScreenMotif, 0.0f},
		{EShowScalar::MotifLevel, MotifLevel, 0.0f},
		{EShowScalar::BackdropLevel, BackdropLevel, 1.0f},
		{EShowScalar::FlameLevel, FlameLevel, 0.0f},
		{EShowScalar::FlameAge, FlameAge, static_cast<float>(FlameAgeWhenOut)},
		{EShowScalar::WallLevel, WallLevel, static_cast<float>(WallLevelIndoors)},
		{EShowScalar::Mist, Mist, 1.0f},
		{EShowScalar::Haze, Haze, 1.0f},
		{EShowScalar::Smoke, Smoke, 0.0f},
	};

	/** Whether every field of `Scalars` stands at its enumerator's place, and every enumerator has its field. */
	constexpr bool AreScalarsInOrder()
	{
		for (int32 Place = 0; Place < UE_ARRAY_COUNT(Scalars); ++Place)
		{
			if (static_cast<int32>(Scalars[Place].Field) != Place)
			{
				return false;
			}
		}

		return UE_ARRAY_COUNT(Scalars) == static_cast<int32>(EShowScalar::Smoke) + 1;
	}

	static_assert(AreScalarsInOrder(), "Scalars holds every EShowScalar at its enumerator's place.");

	/** A scalar field by its enumerator. */
	constexpr const FScalarField& ScalarOf(const EShowScalar Field)
	{
		return Scalars[static_cast<int32>(Field)];
	}

	/**
	 * The scalar fields a frame's push leaves as they are, since the desk, the air's part and the smoke's set them: the
	 * last of `Scalars`.
	 */
	inline constexpr int32 HeldScalarCount = 4;

	/** The vector fields, in the order the collection holds them. */
	inline constexpr const TCHAR* Vectors[] = {Primary, Secondary, ScreenPrimary, ScreenSecondary};

	/**
	 * How many vector fields there are.
	 */
	inline constexpr int32 VectorCount = UE_ARRAY_COUNT(Vectors);

	/**
	 * The show's parameter collection, to find once and keep in a property; null, with an error naming the asset, where
	 * the Generator has not written it. The stage asks the world for its instance as it writes
	 * (`UWorld::GetParameterCollectionInstance`): an instance holds its collection only weakly, so one kept alone dies
	 * with it at the next garbage collection.
	 */
	PERIHELION_API UMaterialParameterCollection* FindCollection();

	/**
	 * Writes a show state into an instance of the show's parameter collection, every field but the held ones
	 * (`HeldScalarCount`), by field names made once, so a frame's push makes no name and looks up no asset.
	 */
	PERIHELION_API void Push(UMaterialParameterCollectionInstance& Collection, const FShowState& State);

	/** Sets the LED wall's master level, clamped to 0 to 1 of its rated white. */
	PERIHELION_API void SetWallLevel(UMaterialParameterCollectionInstance& Collection, float Level);

	/**
	 * Sets how strongly the mist in the air stands out, over its design; under 0 it counts as 0.
	 */
	PERIHELION_API void SetMist(UMaterialParameterCollectionInstance& Collection, float Share);

	/**
	 * Sets how much haze hangs in the hall, over its design; under 0 it counts as 0.
	 */
	PERIHELION_API void SetHaze(UMaterialParameterCollectionInstance& Collection, float Share);

	/**
	 * Sets whether the smoke machines have smoke in the air.
	 */
	PERIHELION_API void SetSmoke(UMaterialParameterCollectionInstance& Collection, bool bHasSmoke);

	/**
	 * A show state's scalars in the order of `Scalars`, for a pass of the stage's own that shows what the materials
	 * show: the held ones that no state has stand at their defaults.
	 */
	PERIHELION_API TArray<float> ScalarsOf(const FShowState& State);

	/**
	 * A show state's colours in the order of `Vectors`, for the materials and for a pass of the stage's own.
	 */
	PERIHELION_API TStaticArray<FLinearColor, VectorCount> VectorsOf(const FShowState& State);

	/**
	 * Has Lumen capture a screen's light again, so the hall's bounce follows the content the frame moved rather than trailing it by seconds; a screen's part calls it for each of its components
	 * with a frame that moved the show. Does nothing for a component off the scene, or while `r.Perihelion.Screens.LumenRecapture` is 0.
	 */
	PERIHELION_API void RecaptureLight(UPrimitiveComponent& Screen);

	/** The shader names of the screens' looks and motifs (`EScreenLook`, `EScreenMotif`) with their values, which the materials' HLSL compares the show's fields with. */
	PERIHELION_API TConstArrayView<TPair<FString, int32>> ShaderDefines();
}
