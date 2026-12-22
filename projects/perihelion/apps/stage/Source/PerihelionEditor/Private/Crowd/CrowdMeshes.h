#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

class UMaterial;
class UMaterialInterface;
class USkeletalMesh;
class USkeleton;

namespace Perihelion
{
	class FGeneratorContext;
}

/**
 * The crowd's meshes: a body of the cast rebuilt for the crowd, Nanite and optimised for instancing so the GPU animates
 * thousands of it, each vertex marked with the part of the person it belongs to (skin, hair, top, sleeve, trousers,
 * shoes, a phone's screen) so one material dresses every person from their per-instance look.
 */
namespace Perihelion::CrowdMeshes
{
	/**
	 * The parts of a person a vertex belongs to, written into the mesh's second UV channel as
	 * `(Region + 0.5) / RegionScale`.
	 */
	enum class ERegion : uint8
	{
		/**
		 * Face, neck and hands.
		 */
		Skin,

		/**
		 * The crown and the back of the head.
		 */
		Hair,

		/**
		 * The trunk under the top.
		 */
		Top,

		/**
		 * The upper arm, covered by a sleeve of at least half length.
		 */
		UpperArm,

		/**
		 * The forearm, covered by a full sleeve.
		 */
		Forearm,

		/**
		 * The hips and thighs under the bottom.
		 */
		Bottom,

		/**
		 * The calves, covered by full-length trousers.
		 */
		Calf,

		/**
		 * The feet.
		 */
		Shoes,

		/**
		 * A held phone's screen, which glows as the person's look says.
		 */
		PhoneScreen,

		/**
		 * The rest of that phone.
		 */
		PhoneBody,
	};

	/**
	 * What the second UV channel's u is multiplied by to give the region.
	 */
	inline constexpr float RegionScale = 16.0f;

	/**
	 * The region a bone's vertices belong to, by the mannequin's bone names (twist and corrective bones by their limb's
	 * name).
	 */
	ERegion RegionOfBone(FStringView BoneName);

	/**
	 * The usage flags a crowd material lacks, by name and comma-separated, empty when it has them all: without one the
	 * engine draws the crowd with its default material.
	 */
	FString MissingUsages(const UMaterial& Material);

	/**
	 * Why a mesh cannot be drawn by the crowd, naming the mesh and the setting it lacks; nothing when it can.
	 */
	TOptional<FString> CheckInstancing(const USkeletalMesh& Mesh);

	/**
	 * Rebuilds a body as a crowd mesh, with a phone in its right hand where asked, on the crowd's skeleton and drawn
	 * with its material; a failure names the body and what it lacks.
	 */
	TValueOrError<USkeletalMesh*, FString> Write(FGeneratorContext& Context, FStringView Name, const USkeletalMesh& Body, USkeleton& Skeleton, UMaterialInterface& Material, bool bHoldsPhone);
}
