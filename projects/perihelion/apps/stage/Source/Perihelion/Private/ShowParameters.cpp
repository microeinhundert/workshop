#include "ShowParameters.h"

#include "Containers/StaticArray.h"
#include "Engine/World.h"
#include "Logging/StructuredLog.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"

#include "StageAssets.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionShowParameters, Log, All);

namespace Perihelion::ShowParameters
{
	namespace
	{
		/** Names for a list of fields, made once. */
		template <int32 Count> TStaticArray<FName, Count> NamesOf(const TCHAR* const (&Fields)[Count])
		{
			TStaticArray<FName, Count> Names;

			for (int32 Field = 0; Field < Count; ++Field)
			{
				Names[Field] = FName(Fields[Field]);
			}

			return Names;
		}
	}

	float DefaultScalar(const TCHAR* const Field)
	{
		if (FCString::Strcmp(Field, BackdropLevel) == 0)
		{
			return 1.0f;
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
		static const TStaticArray<FName, UE_ARRAY_COUNT(Scalars)> ScalarNames = NamesOf(Scalars);
		static const TStaticArray<FName, UE_ARRAY_COUNT(Vectors)> VectorNames = NamesOf(Vectors);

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
		static_assert(UE_ARRAY_COUNT(Values) == UE_ARRAY_COUNT(Scalars), "Every scalar field is written.");

		for (int32 Field = 0; Field < UE_ARRAY_COUNT(Values); ++Field)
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
}
