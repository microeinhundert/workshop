#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "Crowd/People/PersonMesher.h"

class UMaterialInterface;

namespace Perihelion
{
	class FGeneratorContext;
}

/**
 * The materials that draw the crowd's people, one per surface of `EPersonSurface`. A person's own colours reach
 * them as custom data (`EPerihelionCrowdLook`): an instance's in the crowd's instanced meshes, the primitive's on a
 * person drawn alone.
 */
namespace Perihelion::PeopleMaterials
{
	/**
	 * Bakes the people's textures and writes and compiles their materials, in `EPersonSurface`'s order. Fails,
	 * saying why, where one cannot be written or does not compile.
	 */
	TValueOrError<TArray<UMaterialInterface*>, FString> Write(FGeneratorContext& Context);
}
