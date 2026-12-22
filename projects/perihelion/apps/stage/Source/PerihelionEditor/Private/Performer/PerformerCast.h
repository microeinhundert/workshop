#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "PerihelionPerformer.h"

class UPerihelionCrowd;
class USkeletalMesh;
class USkeleton;

namespace Perihelion
{
	class FGeneratorContext;
}

/**
 * Where the performer comes from: a body and its moves at the decks (`EPerihelionPerformerMove`), the hands on the
 * controls where the booth's layout puts them (`PerformerLayout`). The `Crowd` step writes the performer from them and
 * never sees where they came from. Today the body is the crowd's first stand-in and the moves are keyed here with the
 * engine's two-bone IK; the MetaHuman step replaces this file's implementation (`PerformerStandIn.cpp`) and nothing
 * else.
 */
namespace Perihelion::PerformerCast
{
	/**
	 * The performer's body, from the crowd the Generator wrote: a mesh on the crowd's skeleton, dressed by the crowd's
	 * material.
	 */
	USkeletalMesh* Body(const UPerihelionCrowd& Crowd);

	/**
	 * Records the moves on the body's skeleton, one clip per `EPerihelionPerformerMove` in its order, at the score's
	 * tempo. A failure names the asset and what it lacks.
	 */
	TValueOrError<TArray<FPerihelionPerformerClip>, FString> Moves(FGeneratorContext& Context, USkeleton& Skeleton);
}
