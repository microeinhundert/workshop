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
			{Time, State.Seconds},
			{Beat, State.Beat},
			{Hit, State.Hit},
			{Fire, State.Fire},
			{Act, State.Act},
			{CueMix, State.CueMix},
			{CueLook, State.CueLook},
			{CueDim, State.CueDim},
			{PyroAge, State.PyroAge},
			{AirTime, State.Seconds},
			{Isolated, State.bIsIsolated ? 1.0 : 0.0},
		};

		for (const TPair<const TCHAR*, double>& Scalar : Values)
		{
			Instance->SetScalarParameterValue(Scalar.Key, static_cast<float>(Scalar.Value));
		}

		Instance->SetVectorParameterValue(Ice, State.Ice);
		Instance->SetVectorParameterValue(Violet, State.Violet);

		return true;
	}
}
