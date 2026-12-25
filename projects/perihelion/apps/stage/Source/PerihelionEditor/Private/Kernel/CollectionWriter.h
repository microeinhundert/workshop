#pragma once

#include "CoreMinimal.h"

class UMaterialParameterCollection;

namespace Perihelion
{
	class FGeneratorContext;

	/**
	 * Writes the parameter collections the stage's materials read: the show's state and the plumes the beams cross.
	 */
	namespace CollectionWriter
	{
		/**
		 * A scalar field of a collection.
		 */
		struct FScalarField
		{
			/**
			 * Its name, as the materials read it.
			 */
			FName Name;

			/**
			 * Its value until the stage writes it.
			 */
			float Default = 0.0f;
		};

		/**
		 * Writes a collection at `StageAssets::MaterialPath(Name)` with its scalar fields and its vector fields (zeros
		 * until the stage writes them), in the order given. The identities the engine would draw at random follow from
		 * the path, the fields' names and their layout, so two runs write the same bytes and a field added or moved
		 * gives every material that reads the collection new shaders.
		 */
		UMaterialParameterCollection& Write(FGeneratorContext& Context, FStringView Name, TConstArrayView<FScalarField> Scalars, TConstArrayView<FName> Vectors);
	}
}
