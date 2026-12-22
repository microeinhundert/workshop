#include "Effects/PlumeExpressions.h"

#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionCollectionParameter.h"
#include "Materials/MaterialParameterCollection.h"

#include "PlumeBlock.h"

namespace Perihelion::PlumeExpressions
{
	namespace
	{
		/**
		 * A field of the collection. The Generator writes every field `PlumeBlock` names, so one that is missing is a broken invariant.
		 */
		FGraphValue Field(FMaterialGraph& Graph, UMaterialParameterCollection& Collection, const FString& Name)
		{
			UMaterialExpressionCollectionParameter& Expression = *CastChecked<UMaterialExpressionCollectionParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), UMaterialExpressionCollectionParameter::StaticClass()));
			Expression.Collection = &Collection;
			Expression.ParameterName = FName(Name);
			Expression.ParameterId = Collection.GetParameterId(Expression.ParameterName);
			checkf(Expression.ParameterId.IsValid(), TEXT("%s has no field %s"), *Collection.GetName(), *Name);

			return {&Graph, &Expression};
		}
	}

	FReader Read(FMaterialGraph& Graph, UMaterialParameterCollection& Collection)
	{
		static_assert(PlumeBlock::VectorsPerPlume == 4, "StagePlumes.ush reads a plume from four vectors.");

		FReader Reader;
		Reader.Inputs.Emplace(TEXT("PlumeCount"), Field(Graph, Collection, PlumeBlock::Count));
		Reader.Prologue = TEXT("FStagePlumes Plumes;\nPlumes.Count = int(PlumeCount);\n");

		for (int32 Plume = 0; Plume < PlumeBlock::Capacity; ++Plume)
		{
			for (int32 Vector = 0; Vector < PlumeBlock::VectorsPerPlume; ++Vector)
			{
				const FString Name = PlumeBlock::VectorName(Plume, Vector);
				Reader.Inputs.Emplace(FName(Name), Field(Graph, Collection, Name));
				Reader.Prologue += FString::Printf(TEXT("Plumes.Vectors[%d] = %s;\n"), Plume * PlumeBlock::VectorsPerPlume + Vector, *Name);
			}
		}

		return Reader;
	}
}
