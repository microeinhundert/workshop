#pragma once

#include "CoreMinimal.h"
#include "ReferenceSkeleton.h"
#include "Templates/ValueOrError.h"

#include "Crowd/People/PersonMesher.h"
#include "PerihelionCrowd.h"

class USkeletalMesh;
class USkeleton;

namespace Perihelion
{
	class FGeneratorContext;
}

/**
 * Where the crowd's people come from: a cast of bodies on one skeleton and a repertoire of motions recorded on it. The
 * `Crowd` step turns them into the stage's crowd (instancing meshes, their GPU animation) and never sees where they
 * came from: another cast replaces this file's implementation and nothing else. The bodies behind it (`CrowdCast.cpp`)
 * are the people designed in code (`CrowdDesigns`), on the skeleton of the engine's mannequin; the motions
 * (`CrowdRepertoire.cpp`) are keyed in code.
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
		 * The body as it is drawn near the lens and as the crowd's instances draw it, skinned to the cast's skeleton by
		 * its bones' indices, in its reference pose, its material ids `EPersonSurface`'s.
		 */
		TSharedPtr<const PersonMesher::FPerson> Meshes;

		/**
		 * How tall the mesh stands, metres.
		 */
		double HeightMetres = 1.8;

		/**
		 * How tall the people it plays are on average, metres.
		 */
		double TypicalHeightMetres = 1.8;
	};

	/**
	 * The cast.
	 */
	struct FCast
	{
		/**
		 * The skeleton every body is skinned to.
		 */
		FReferenceSkeleton Bones;

		/**
		 * The crowd's bodies.
		 */
		TArray<FBody> Bodies;

		/**
		 * The performer's.
		 */
		FBody Performer;
	};

	/**
	 * The engine's mannequin, whose skeleton the cast stands on and whose skin says how flesh follows it; a failure
	 * names what the engine lacks.
	 */
	TValueOrError<USkeletalMesh*, FString> Mannequin();

	/**
	 * The skeleton the cast stands on, without its bodies; a failure names what the engine lacks.
	 */
	TValueOrError<FReferenceSkeleton, FString> Bones();

	/**
	 * Builds the cast; a failure names the asset or the body and what it lacks.
	 */
	TValueOrError<FCast, FString> Cast();

	/**
	 * Records the repertoire on the crowd's own skeleton, one clip per `EPerihelionCrowdMotion` in its order, at the
	 * score's tempo: whole-body motions with the arms hanging, and arm layers. A failure names the asset and what it
	 * lacks.
	 */
	TValueOrError<TArray<FPerihelionCrowdMotionClip>, FString> Repertoire(FGeneratorContext& Context, USkeleton& Skeleton, const FReferenceSkeleton& Bones);
}
