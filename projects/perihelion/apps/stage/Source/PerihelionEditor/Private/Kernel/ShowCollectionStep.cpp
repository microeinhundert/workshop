#include "Materials/MaterialParameterCollection.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "ShowParameters.h"
#include "StageAssets.h"

// The show's parameter collection, `MPC_Show`: one field per `ShowParameters` field, which the stage actor writes every frame.
PERIHELION_GENERATOR_STEP(ShowCollection, Perihelion::StepOrder::ShowCollection)
{
	const FString PackageName = Perihelion::StageAssets::MaterialPath(Perihelion::StageAssets::ShowCollection);
	UMaterialParameterCollection& Collection = Context.NewAsset<UMaterialParameterCollection>(PackageName);

	for (const TCHAR* const Field : Perihelion::ShowParameters::Scalars)
	{
		FCollectionScalarParameter Parameter;
		Parameter.ParameterName = Field;
		Parameter.DefaultValue = Perihelion::ShowParameters::DefaultScalar(Field);
		Collection.ScalarParameters.Add(Parameter);
	}

	for (const TCHAR* const Field : Perihelion::ShowParameters::Vectors)
	{
		FCollectionVectorParameter Parameter;
		Parameter.ParameterName = Field;
		Parameter.DefaultValue = FLinearColor::Black;
		Collection.VectorParameters.Add(Parameter);
	}

	Collection.PostEditChange();

	// The engine draws the collection's state and each field's identity at random, and every material that reads a field keys its shaders on both.
	Collection.StateId = Perihelion::FGeneratorContext::StableGuid(PackageName);

	for (FCollectionScalarParameter& Parameter : Collection.ScalarParameters)
	{
		Parameter.Id = Perihelion::FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *PackageName, *Parameter.ParameterName.ToString()));
	}

	for (FCollectionVectorParameter& Parameter : Collection.VectorParameters)
	{
		Parameter.Id = Perihelion::FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *PackageName, *Parameter.ParameterName.ToString()));
	}

	return MakeValue();
}
