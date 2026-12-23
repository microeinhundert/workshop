#pragma once

#include "CoreMinimal.h"
#include "ReferenceSkeleton.h"

/**
 * The crowd's skeleton: the bones of the engine's mannequin, whose motions it can play, and a face's own that the
 * mannequin lacks: a jaw, two eyes and two upper lids, all on the head.
 */
namespace Perihelion::PersonSkeleton
{
	/**
	 * The jaw, which turns about the line between the ears.
	 */
	inline constexpr const TCHAR* Jaw = TEXT("jaw");

	/**
	 * The eyeballs, left first, each turning about its middle, their axes the body's in the reference pose.
	 */
	inline constexpr const TCHAR* Eyes[2] = {TEXT("eye_l"), TEXT("eye_r")};

	/**
	 * The upper lids, left first, each turning about its eyeball's middle.
	 */
	inline constexpr const TCHAR* Lids[2] = {TEXT("lid_l"), TEXT("lid_r")};

	/**
	 * The component-space transforms of a skeleton's reference pose, bone by bone.
	 */
	TArray<FTransform> ReferencePose(const FReferenceSkeleton& Bones);

	/**
	 * A body's skeleton with the face's bones after its own.
	 */
	FReferenceSkeleton WithFace(const FReferenceSkeleton& Body);
}
