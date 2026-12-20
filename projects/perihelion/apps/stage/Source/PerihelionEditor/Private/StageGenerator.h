#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

/** The Generator's work: every asset of the stage and its map, built from code and saved under `Content/`. */
namespace Perihelion::StageGenerator
{
	/** Builds and saves the stage's materials, its Nanite meshes and its map. Fails, saying why, at the first asset the engine cannot build or save. */
	TValueOrError<void, FString> Generate();
}
