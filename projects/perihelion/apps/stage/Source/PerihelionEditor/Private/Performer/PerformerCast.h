#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "PerihelionPerformer.h"

class USkeleton;

namespace Perihelion
{
	class FGeneratorContext;
}

/**
 * The performer's moves at the decks (`EPerihelionPerformerMove`), the hands on the controls where the booth's layout
 * puts them (`PerformerLayout`). The body is the crowd's cast's to give (`CrowdCast::FCast::Performer`); the moves
 * (`PerformerStandIn.cpp`) are keyed in code on its skeleton.
 */
namespace Perihelion::PerformerCast
{
	/**
	 * Records the moves on the body's skeleton, one clip per `EPerihelionPerformerMove` in its order, at the score's
	 * tempo. A failure names the asset and what it lacks.
	 */
	TValueOrError<TArray<FPerihelionPerformerClip>, FString> Moves(FGeneratorContext& Context, USkeleton& Skeleton);
}
