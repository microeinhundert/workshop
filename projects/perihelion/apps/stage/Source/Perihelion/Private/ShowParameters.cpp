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

		/**
		 * The name of a scalar field, or of a vector field.
		 */
		const TCHAR* NameOf(const FScalarField& Field)
		{
			return Field.Name;
		}

		const TCHAR* NameOf(const TCHAR* const Field)
		{
			return Field;
		}

		/**
		 * Names for the first `Count` of a list of fields, made once.
		 */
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
		 * A scalar field's value in a frame. The wall's level is the desk's, which
		 * `SetWallLevel` writes, and the mist, the haze and the smoke are the air's
		 * parts' (`SetMist`, `SetHaze`, `SetSmoke`), as designed whatever the frame.
		 */
		double ValueOf(const EShowScalar Field, const FShowFrame& Frame)
		{
			const FShowState& State = Frame.Show;

			switch (Field)
			{
				case EShowScalar::Time:
					return Frame.AirSeconds;
				case EShowScalar::Beat:
					return State.Clock.Beat;
				case EShowScalar::Pulse:
					return State.Clock.Pulse;
				case EShowScalar::Act:
					return State.bIsOver || State.bHasOwnActs ? NoAct : static_cast<double>(State.Clock.Act);
				case EShowScalar::ActCross:
					return State.Screens.ActCross;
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
				case EShowScalar::Count:
					break;
			}

			return 0.0;
		}

		/**
		 * How many vector fields there are.
		 */
		constexpr int32 VectorCount = UE_ARRAY_COUNT(Vectors);

		/**
		 * A show state's colours in the order of `Vectors`.
		 */
		TStaticArray<FLinearColor, VectorCount> VectorsOf(const FShowState& State)
		{
			return {State.Palette.Primary, State.Palette.Secondary, State.Screens.Primary};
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

	void Push(UMaterialParameterCollectionInstance& Collection, const FShowFrame& Frame)
	{
		static const TStaticArray<FName, StateScalarCount> ScalarNames = NamesOf<StateScalarCount>(Scalars);
		static const TStaticArray<FName, VectorCount> VectorNames = NamesOf<VectorCount>(Vectors);

		for (int32 Field = 0; Field < StateScalarCount; ++Field)
		{
			Collection.SetScalarParameterValue(ScalarNames[Field], static_cast<float>(ValueOf(Scalars[Field].Field, Frame)));
		}

		const TStaticArray<FLinearColor, VectorCount> Colors = VectorsOf(Frame.Show);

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

	void RecaptureLight(UPrimitiveComponent& Screen)
	{
		// A part the stage rebuilt leaves its old components unregistered, without a scene to tell.
		if (Screen.SceneProxy && CVarScreensLumenRecapture.GetValueOnGameThread() != 0)
		{
			Screen.InvalidateLumenSurfaceCache();
		}
	}
}
