#include "Kernel/CollectionWriter.h"

#include "Materials/MaterialParameterCollection.h"

#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"

namespace Perihelion::CollectionWriter
{
	UMaterialParameterCollection& Write(FGeneratorContext& Context, const FStringView Name, const TConstArrayView<FScalarField> Scalars, const TConstArrayView<FName> Vectors)
	{
		const FString PackageName = StageAssets::MaterialPath(Name);
		UMaterialParameterCollection& Collection = Context.NewAsset<UMaterialParameterCollection>(PackageName);

		for (const FScalarField& Field : Scalars)
		{
			FCollectionScalarParameter Parameter;
			Parameter.ParameterName = Field.Name;
			Parameter.DefaultValue = Field.Default;
			Collection.ScalarParameters.Add(Parameter);
		}

		for (const FName Field : Vectors)
		{
			FCollectionVectorParameter Parameter;
			Parameter.ParameterName = Field;
			Parameter.DefaultValue = FLinearColor::Black;
			Collection.VectorParameters.Add(Parameter);
		}

		Collection.PostEditChange();

		// The engine draws the collection's state and each field's identity at random, and every material that reads a
		// field keys its shaders on both. The fields' layout is compiled into those shaders, so the state follows the
		// fields: from the path alone, a field added or moved would leave every material drawing with the layout an
		// earlier run compiled.
		for (FCollectionScalarParameter& Parameter : Collection.ScalarParameters)
		{
			Parameter.Id = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *PackageName, *Parameter.ParameterName.ToString()));
		}

		for (FCollectionVectorParameter& Parameter : Collection.VectorParameters)
		{
			Parameter.Id = FGeneratorContext::StableGuid(FString::Printf(TEXT("%s/%s"), *PackageName, *Parameter.ParameterName.ToString()));
		}

		Collection.StateId = FGeneratorContext::ContentGuid(FString::Printf(TEXT("%s/StateId"), *PackageName), {&Collection});

		return Collection;
	}
}
