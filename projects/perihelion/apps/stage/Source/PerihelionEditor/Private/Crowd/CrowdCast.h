#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

#include "PerihelionCrowd.h"

class USkeletalMesh;
class USkeleton;
struct FReferenceSkeleton;

namespace Perihelion
{
	class FGeneratorContext;
}

/**
 * Where the crowd's people come from: a cast of bodies on one skeleton and a repertoire of motions recorded on it. The
 * `Crowd` step turns them into the stage's crowd (instancing meshes, their GPU animation, the material that dresses
 * them) and never sees where they came from. Today both are stand-ins, the engine's mannequins and motions keyed here;
 * the MetaHuman step replaces this file's implementation (`CrowdStandIn.cpp`) and nothing else.
 */
namespace Perihelion::CrowdCast
{
	/**
	 * One body of the cast as its source delivers it.
	 */
	struct FBody
	{
		/**
		 * Its name in the crowd's asset names.
		 */
		FString Name;

		/**
		 * The body's mesh, skinned to the cast's skeleton, in its reference pose; its first LOD is the one the crowd
		 * draws.
		 */
		USkeletalMesh* Mesh = nullptr;

		/**
		 * Its standing height, metres.
		 */
		double HeightMetres = 1.75;
	};

	/**
	 * The bodies of the cast, which share one skeleton's bones.
	 */
	TValueOrError<TArray<FBody>, FString> Bodies();

	/**
	 * Records the repertoire on the crowd's own skeleton, one clip per `EPerihelionCrowdMotion` in its order, at the
	 * score's tempo: whole-body motions with the arms hanging, and arm layers. A failure names the asset and what it
	 * lacks.
	 */
	TValueOrError<TArray<FPerihelionCrowdMotionClip>, FString> Repertoire(FGeneratorContext& Context, USkeleton& Skeleton, const FReferenceSkeleton& Bones);
}
