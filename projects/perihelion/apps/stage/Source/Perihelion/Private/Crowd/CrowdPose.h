#pragma once

#include "CoreMinimal.h"

#include "Crowd/CrowdMotion.h"
#include "Crowd/LayeredPose.h"

class UPerihelionCrowd;
class USkeletalMesh;

namespace Perihelion
{
	/**
	 * A crowd body's pose on the CPU, evaluated the way its GPU animation plays a track (`FLayeredPose`): the layers of
	 * `CrowdAssets::ELayer` from the track's pose, the arm layers through the crowd's arm mask, mirrored where the
	 * track is. A person drawn in full near the lens stands in exactly the pose their instance would show.
	 */
	class FCrowdPose
	{
	public:
		/**
		 * The evaluator of a body mesh of a crowd: the crowd's repertoire, its mirror table and its arm mask.
		 */
		FCrowdPose(const UPerihelionCrowd& Crowd, USkeletalMesh& Mesh);

		/**
		 * Evaluates a track's pose, mirrored or not, into local bone transforms in the order of the mesh's reference
		 * skeleton.
		 */
		void Evaluate(const CrowdMotion::FTrackPose& Pose, bool bIsMirrored, TArrayView<FTransform> Local);

	private:
		/**
		 * The evaluator of the body's bones, whose clips are the crowd's repertoire in `EPerihelionCrowdMotion`'s
		 * order.
		 */
		FLayeredPose Layered;
	};
}
