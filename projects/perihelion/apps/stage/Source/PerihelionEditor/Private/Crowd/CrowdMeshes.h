#pragma once

#include "CoreMinimal.h"
#include "DynamicMesh/DynamicMesh3.h"
#include "Templates/ValueOrError.h"

class UMaterial;
class UMaterialInterface;
class USkeletalMesh;
class USkeleton;
struct FReferenceSkeleton;

namespace Perihelion
{
	class FGeneratorContext;
}

/**
 * The crowd's meshes: a body of the cast saved as a skeletal mesh, Nanite and optimised for instancing so the GPU
 * animates thousands of it, with a phone in its right hand where asked.
 */
namespace Perihelion::CrowdMeshes
{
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
	 * Saves a body as a crowd mesh on the crowd's skeleton, drawn with a material per `EPersonSurface`; its
	 * hair and lenses are left out of ray tracing, which would take their cards for solid. A failure names the body
	 * and what it lacks.
	 */
	TValueOrError<USkeletalMesh*, FString> Write(FGeneratorContext& Context, FStringView Name, const UE::Geometry::FDynamicMesh3& Body, const FReferenceSkeleton& Bones, USkeleton& Skeleton, TConstArrayView<UMaterialInterface*> Materials, bool bHoldsPhone);
}
