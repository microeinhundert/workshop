#pragma once

#include "CoreMinimal.h"
#include "DynamicMesh/DynamicMesh3.h"
#include "Templates/ValueOrError.h"

#include "Crowd/People/PersonDesign.h"
#include "Crowd/People/PersonPart.h"

class USkeletalMesh;
struct FReferenceSkeleton;

/**
 * Builds a person of the cast as a skinned mesh for near and one for the crowd: the head, the hands and whatever skin
 * shows from the body's form, the eyes, the hair as cards, the clothes draped, each part weighted to the crowd's
 * skeleton and marked with what the crowd's materials need to know of it.
 */
namespace Perihelion::PersonMesher
{
	/**
	 * The joints of a skeleton in its reference pose; a failure names the first bone it lacks.
	 */
	TValueOrError<BodyForm::FJoints, FString> JointsOf(const FReferenceSkeleton& Bones);

	/**
	 * A person's two meshes.
	 */
	struct FPerson
	{
		/**
		 * The one they are drawn with near the lens, in every detail.
		 */
		UE::Geometry::FDynamicMesh3 Near;

		/**
		 * The one they are drawn with as one of the crowd: the same outline with a fifth of the triangles and the hair
		 * as solid locks.
		 */
		UE::Geometry::FDynamicMesh3 Crowd;
	};

	/**
	 * Builds a person on a skeleton (`PersonSkeleton`), their skin weights taken from a body whose skeleton's bones it
	 * starts with; a failure says what the engine's tools reported.
	 */
	TValueOrError<FPerson, FString> Build(const FPersonDesign& Design, const FReferenceSkeleton& Bones, USkeletalMesh& Skinned);
}
