#include "ShowParameters.h"

#include "Engine/World.h"
#include "Materials/MaterialParameterCollection.h"
#include "Materials/MaterialParameterCollectionInstance.h"

#include "StageAssets.h"

namespace Perihelion::ShowParameters
{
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

		const TPair<const TCHAR*, double> Values[] = {
			{Time, State.Clock.Seconds},
			{Beat, State.Clock.Beat},
			{Hit, State.Clock.Pulse},
			{Fire, State.Effects.FlameLevel},
			{Act, State.bIsSolo ? 0.0 : static_cast<double>(State.Clock.Act)},
			{CueMix, State.Cue.Level},
			{CueLook, static_cast<double>(State.Screens.Motif) + 1.0},
			{CueDim, State.Screens.BackdropLevel},
			{PyroAge, State.Effects.Flames.bIsRunning ? State.Effects.Flames.Elapsed : 99.0},
			{AirTime, State.Clock.Seconds},
			{Isolated, State.bIsSolo ? 1.0 : 0.0},
		};

		for (const TPair<const TCHAR*, double>& Scalar : Values)
		{
			Instance->SetScalarParameterValue(Scalar.Key, static_cast<float>(Scalar.Value));
		}

		Instance->SetVectorParameterValue(Ice, State.Palette.Primary);
		Instance->SetVectorParameterValue(Violet, State.Palette.Secondary);

		return true;
	}
}
