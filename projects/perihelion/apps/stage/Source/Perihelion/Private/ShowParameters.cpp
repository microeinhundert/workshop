#include "ShowParameters.h"

#include "Components/PrimitiveComponent.h"
#include "Containers/StaticArray.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"

#include "StageAssets.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionShowParameters, Log, All);

namespace Perihelion::ShowParameters
{
	namespace
	{
		/** The scalar fields the show state writes: every scalar but the desk's. */
		constexpr int32 StateScalarCount = UE_ARRAY_COUNT(Scalars) - DeskScalarCount;

		TAutoConsoleVariable<int32> CVarScreensLumenRecapture(TEXT("r.Perihelion.Screens.LumenRecapture"), 1,
			TEXT("1: every frame that moves the show, Lumen captures the light of the screens and edge lights again, so the hall's bounce follows their content without lag. ")
				TEXT("0: Lumen refreshes them at its own pace (r.LumenScene.SurfaceCache.CardCaptureRefreshFraction), which trails the content by seconds."),
			ECVF_Scalability);

		/** Names for the first `Count` of a list of fields, made once. */
		template <int32 Count, int32 Listed> TStaticArray<FName, Count> NamesOf(const TCHAR* const (&Fields)[Listed])
		{
			static_assert(Count <= Listed, "The names come from the list.");

			TStaticArray<FName, Count> Names;

			for (int32 Field = 0; Field < Count; ++Field)
			{
				Names[Field] = FName(Fields[Field]);
			}

			return Names;
		}

		/** The shader name of each look and motif. */
		TArray<TPair<FString, int32>> BuildShaderDefines()
		{
			const TPair<const TCHAR*, EScreenLook> Looks[] = {
				{TEXT("LOOK_CORONA"), EScreenLook::Corona},
				{TEXT("LOOK_HORIZON"), EScreenLook::Horizon},
				{TEXT("LOOK_RINGS"), EScreenLook::Rings},
				{TEXT("LOOK_CHEVRON"), EScreenLook::Chevron},
				{TEXT("LOOK_AMBER_STRIPES"), EScreenLook::AmberStripes},
				{TEXT("LOOK_MAGENTA_STRIPES"), EScreenLook::MagentaStripes},
			};
			const TPair<const TCHAR*, EScreenMotif> Motifs[] = {
				{TEXT("MOTIF_WIPE"), EScreenMotif::Wipe},
				{TEXT("MOTIF_DIAMOND"), EScreenMotif::Diamond},
				{TEXT("MOTIF_RIPPLE"), EScreenMotif::Ripple},
				{TEXT("MOTIF_WAVE"), EScreenMotif::Wave},
				{TEXT("MOTIF_DIAGONALS"), EScreenMotif::Diagonals},
				{TEXT("MOTIF_BOX"), EScreenMotif::Box},
			};

			TArray<TPair<FString, int32>> Defines;

			for (const TPair<const TCHAR*, EScreenLook>& Look : Looks)
			{
				Defines.Emplace(FString::Printf(TEXT("PERIHELION_%s"), Look.Key), static_cast<int32>(Look.Value));
			}

			for (const TPair<const TCHAR*, EScreenMotif>& Motif : Motifs)
			{
				Defines.Emplace(FString::Printf(TEXT("PERIHELION_%s"), Motif.Key), static_cast<int32>(Motif.Value));
			}

			return Defines;
		}
	}

	float DefaultScalar(const TCHAR* const Field)
	{
		if (FCString::Strcmp(Field, BackdropLevel) == 0)
		{
			return 1.0f;
		}

		if (FCString::Strcmp(Field, WallLevel) == 0)
		{
			return static_cast<float>(WallLevelIndoors);
		}

		return FCString::Strcmp(Field, FlameAge) == 0 ? static_cast<float>(FlameAgeWhenOut) : 0.0f;
	}

	UMaterialParameterCollectionInstance* FindCollection(UWorld& World)
	{
		const FString Path = StageAssets::ObjectPath(StageAssets::MaterialPath(StageAssets::ShowCollection));
		UMaterialParameterCollection* const Collection = LoadObject<UMaterialParameterCollection>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (!Collection)
		{
			UE_LOGFMT(LogPerihelionShowParameters, Error, "The materials read no show state: the Generator has not written {Collection} (npm run unreal:generate).", Path);

			return nullptr;
		}

		return World.GetParameterCollectionInstance(Collection);
	}

	void Push(UMaterialParameterCollectionInstance& Collection, const FShowState& State)
	{
		static const TStaticArray<FName, StateScalarCount> ScalarNames = NamesOf<StateScalarCount>(Scalars);
		static const TStaticArray<FName, UE_ARRAY_COUNT(Vectors)> VectorNames = NamesOf<UE_ARRAY_COUNT(Vectors)>(Vectors);

		const FEffectCue& Flames = State.Effects.Flames;
		// In the order of `Scalars`.
		const double Values[] = {
			State.Clock.Seconds,
			State.Clock.Beat,
			State.Clock.Pulse,
			State.Clock.PhraseBeat,
			static_cast<double>(State.Clock.Act),
			State.Cue.Level,
			static_cast<double>(State.Screens.Look),
			static_cast<double>(State.Screens.Motif),
			State.Screens.MotifLevel,
			State.Screens.BackdropLevel,
			State.Effects.FlameLevel,
			Flames.bIsRunning ? Flames.Elapsed : FlameAgeWhenOut,
			State.bIsSolo ? 1.0 : 0.0,
		};
		static_assert(UE_ARRAY_COUNT(Values) == StateScalarCount, "Every scalar field of the state is written.");

		for (int32 Field = 0; Field < StateScalarCount; ++Field)
		{
			Collection.SetScalarParameterValue(ScalarNames[Field], static_cast<float>(Values[Field]));
		}

		// In the order of `Vectors`.
		const FLinearColor Colors[] = {State.Palette.Primary, State.Palette.Secondary};
		static_assert(UE_ARRAY_COUNT(Colors) == UE_ARRAY_COUNT(Vectors), "Every vector field is written.");

		for (int32 Field = 0; Field < UE_ARRAY_COUNT(Colors); ++Field)
		{
			Collection.SetVectorParameterValue(VectorNames[Field], Colors[Field]);
		}
	}

	void SetWallLevel(UMaterialParameterCollectionInstance& Collection, const float Level)
	{
		static const FName Name = WallLevel;

		Collection.SetScalarParameterValue(Name, FMath::Clamp(Level, 0.0f, 1.0f));
	}

	void RecaptureLight(UPrimitiveComponent& Screen)
	{
		// A part the stage rebuilt leaves its old components unregistered, without a scene to tell.
		if (Screen.SceneProxy && CVarScreensLumenRecapture.GetValueOnGameThread() != 0)
		{
			Screen.InvalidateLumenSurfaceCache();
		}
	}

	TConstArrayView<TPair<FString, int32>> ShaderDefines()
	{
		static const TArray<TPair<FString, int32>> Defines = BuildShaderDefines();

		return Defines;
	}
}
