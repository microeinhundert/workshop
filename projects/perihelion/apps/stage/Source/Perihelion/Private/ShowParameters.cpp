#include "ShowParameters.h"

#include "Engine/World.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"

#include "StageAssets.h"

namespace Perihelion::ShowParameters
{
	float DefaultScalar(const TCHAR* const Field)
	{
		if (FCString::Strcmp(Field, BackdropLevel) == 0)
		{
			return 1.0f;
		}

		return FCString::Strcmp(Field, FlameAge) == 0 ? static_cast<float>(FlameAgeWhenOut) : 0.0f;
	}

	bool PushToCollection(UWorld& World, const FShowState& State)
	{
		static const FString CollectionPath = StageAssets::ObjectPath(StageAssets::MaterialPath(StageAssets::ShowCollection));
		UMaterialParameterCollection* const Collection = LoadObject<UMaterialParameterCollection>(nullptr, *CollectionPath, nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (!Collection)
		{
			return false;
		}

		UMaterialParameterCollectionInstance* const Instance = World.GetParameterCollectionInstance(Collection);

		if (!Instance)
		{
			return false;
		}

		const FEffectCue& Flames = State.Effects.Flames;
		const TPair<const TCHAR*, double> Values[] = {
			{Time, State.Clock.Seconds},
			{Beat, State.Clock.Beat},
			{Pulse, State.Clock.Pulse},
			{PhraseBeat, State.Clock.PhraseBeat},
			{Act, static_cast<double>(State.Clock.Act)},
			{CueLevel, State.Cue.Level},
			{ScreenLook, static_cast<double>(State.Screens.Look)},
			{ScreenMotif, static_cast<double>(State.Screens.Motif)},
			{MotifLevel, State.Screens.MotifLevel},
			{BackdropLevel, State.Screens.BackdropLevel},
			{FlameLevel, State.Effects.FlameLevel},
			{FlameAge, Flames.bIsRunning ? Flames.Elapsed : FlameAgeWhenOut},
			{Solo, State.bIsSolo ? 1.0 : 0.0},
		};
		static_assert(UE_ARRAY_COUNT(Values) == UE_ARRAY_COUNT(Scalars), "Every scalar field is written.");

		for (const TPair<const TCHAR*, double>& Scalar : Values)
		{
			Instance->SetScalarParameterValue(Scalar.Key, static_cast<float>(Scalar.Value));
		}

		Instance->SetVectorParameterValue(Primary, State.Palette.Primary);
		Instance->SetVectorParameterValue(Secondary, State.Palette.Secondary);

		return true;
	}
}
