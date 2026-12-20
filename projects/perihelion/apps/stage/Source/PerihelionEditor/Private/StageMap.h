#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

namespace Perihelion
{
	struct FStageMapAssets;
}

/** The stage map: a world that places the generated meshes, the rig's lights, the haze, the exposure and the audience's view. */
namespace Perihelion::StageMap
{
	/** Builds the stage map at a package path such as `/Game/Maps/Stage` and saves it. Fails where the engine cannot save it. */
	TValueOrError<void, FString> Generate(const FString& PackageName, const FStageMapAssets& Assets);
}
