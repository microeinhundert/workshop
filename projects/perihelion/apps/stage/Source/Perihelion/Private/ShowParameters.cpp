#include "ShowParameters.h"

#include "Components/PrimitiveComponent.h"
#include "Containers/StaticArray.h"
#include "Engine/World.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"

#include "StageAssets.h"

namespace Perihelion::ShowParameters
{
	namespace
	{
		/**
		 * What the show's parameters say of the collection they are written to.
		 */
		DEFINE_LOG_CATEGORY_STATIC(LogPerihelionShowParameters, Log, All);

		/**
		 * The scalar fields the show state writes: every scalar but the held ones.
		 */
		constexpr int32 StateScalarCount = UE_ARRAY_COUNT(Scalars) - HeldScalarCount;

		TAutoConsoleVariable<int32> CVarScreensLumenRecapture(TEXT("r.Perihelion.Screens.LumenRecapture"), 1,
			TEXT("1: every frame that moves the show, Lumen captures the light of the screens and edge lights again, so the hall's bounce follows their content without lag. ")
				TEXT("0: Lumen refreshes them at its own pace (r.LumenScene.SurfaceCache.CardCaptureRefreshFraction), which trails the content by seconds."),
			ECVF_Scalability);

		/** The name of a scalar field, or of a vector field. */
		const TCHAR* NameOf(const FScalarField& Field)
		{
			return Field.Name;
		}

		const TCHAR* NameOf(const TCHAR* const Field)
		{
			return Field;
		}

		/** Names for the first `Count` of a list of fields, made once. */
		template <int32 Count, typename TField, int32 Listed> TStaticArray<FName, Count> NamesOf(const TField (&Fields)[Listed])
		{
			static_assert(Count <= Listed, "The names come from the list.");

			TStaticArray<FName, Count> Names;

			for (int32 Field = 0; Field < Count; ++Field)
			{
				Names[Field] = FName(NameOf(Fields[Field]));
			}

			return Names;
		}

		/**
		 * A scalar field's value in a show state. The wall's level is the desk's, which `SetWallLevel` writes, and the
		 * mist, the haze and the smoke are the air's parts' (`SetMist`, `SetHaze`, `SetSmoke`), as designed whatever
		 * the state.
		 */
		double ValueOf(const EShowScalar Field, const FShowState& State)
		{
			switch (Field)
			{
				case EShowScalar::Time:
					return State.Clock.Seconds;
				case EShowScalar::Beat:
					return State.Clock.Beat;
				case EShowScalar::Pulse:
					return State.Clock.Pulse;
				case EShowScalar::PhraseBeat:
					return State.Clock.PhraseBeat;
				case EShowScalar::Act:
					return static_cast<double>(State.Clock.Act);
				case EShowScalar::CueLevel:
					return State.Cue.Level;
				case EShowScalar::ScreenLook:
					return static_cast<double>(State.Screens.Look);
				case EShowScalar::NextScreenLook:
					return static_cast<double>(State.Screens.NextLook);
				case EShowScalar::ActCross:
					return State.Screens.ActCross;
				case EShowScalar::ScreenMotif:
					return static_cast<double>(State.Screens.Motif);
				case EShowScalar::MotifLevel:
					return State.Screens.MotifLevel;
				case EShowScalar::BackdropLevel:
					return State.Screens.BackdropLevel;
				case EShowScalar::FlameLevel:
					return State.Effects.FlameLevel;
				case EShowScalar::FlameAge:
					return State.Effects.Flames.bIsRunning ? State.Effects.Flames.Elapsed : FlameAgeWhenOut;
				case EShowScalar::WallLevel:
					return State.Screens.WallLevel;
				case EShowScalar::Mist:
				case EShowScalar::Haze:
				case EShowScalar::Smoke:
					return ScalarOf(Field).Default;
			}

			return 0.0;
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

	UMaterialParameterCollection* FindCollection()
	{
		const FString Path = StageAssets::ObjectPath(StageAssets::MaterialPath(StageAssets::ShowCollection));
		UMaterialParameterCollection* const Collection = LoadObject<UMaterialParameterCollection>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (!Collection)
		{
			UE_LOGFMT(LogPerihelionShowParameters, Error, "The materials read no show state: the Generator has not written {Collection} (npm run unreal:generate).", Path);
		}

		return Collection;
	}

	void Push(UMaterialParameterCollectionInstance& Collection, const FShowState& State)
	{
		static const TStaticArray<FName, StateScalarCount> ScalarNames = NamesOf<StateScalarCount>(Scalars);
		static const TStaticArray<FName, VectorCount> VectorNames = NamesOf<VectorCount>(Vectors);

		for (int32 Field = 0; Field < StateScalarCount; ++Field)
		{
			Collection.SetScalarParameterValue(ScalarNames[Field], static_cast<float>(ValueOf(Scalars[Field].Field, State)));
		}

		const TStaticArray<FLinearColor, VectorCount> Colors = VectorsOf(State);

		for (int32 Field = 0; Field < VectorCount; ++Field)
		{
			Collection.SetVectorParameterValue(VectorNames[Field], Colors[Field]);
		}
	}

	void SetWallLevel(UMaterialParameterCollectionInstance& Collection, const float Level)
	{
		static const FName Name = WallLevel;

		Collection.SetScalarParameterValue(Name, FMath::Clamp(Level, 0.0f, 1.0f));
	}

	void SetMist(UMaterialParameterCollectionInstance& Collection, const float Share)
	{
		static const FName Name = Mist;

		Collection.SetScalarParameterValue(Name, FMath::Max(Share, 0.0f));
	}

	void SetHaze(UMaterialParameterCollectionInstance& Collection, const float Share)
	{
		static const FName Name = Haze;

		Collection.SetScalarParameterValue(Name, FMath::Max(Share, 0.0f));
	}

	void SetSmoke(UMaterialParameterCollectionInstance& Collection, const bool bHasSmoke)
	{
		static const FName Name = Smoke;

		Collection.SetScalarParameterValue(Name, bHasSmoke ? 1.0f : 0.0f);
	}

	TStaticArray<FLinearColor, VectorCount> VectorsOf(const FShowState& State)
	{
		return {State.Palette.Primary, State.Palette.Secondary, State.Screens.Primary, State.Screens.Secondary};
	}

	TArray<float> ScalarsOf(const FShowState& State)
	{
		TArray<float> Values;

		for (const FScalarField& Field : Scalars)
		{
			Values.Add(static_cast<float>(ValueOf(Field.Field, State)));
		}

		return Values;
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
