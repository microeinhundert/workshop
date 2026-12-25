#pragma once

#include "CoreMinimal.h"

namespace UE::Geometry
{
	class FDynamicMesh3;
}

namespace Perihelion
{
	class FPlanModel;
}

/**
 * What the Specs read off a modelled mesh to state its design facts.
 */
namespace Perihelion::MeshFacts
{
	/**
	 * A model's bounds in the stage plan, metres.
	 */
	FBox PlanBounds(const FPlanModel& Model);

	/**
	 * How many triangles face against their own corners' normals: none on a mesh whose surface faces outward.
	 */
	int32 TrianglesFacingAgainstNormals(const UE::Geometry::FDynamicMesh3& Mesh);

	/**
	 * The material ids a mesh's triangles carry, ascending, each once.
	 */
	TArray<int32> MaterialIds(const UE::Geometry::FDynamicMesh3& Mesh);

	/**
	 * How many of a model's vertices lie within a distance (metres) of a line through two points of the plan (metres):
	 * none along an edge that is rounded off.
	 */
	int32 VerticesNearLine(const FPlanModel& Model, const FVector& From, const FVector& To, double Distance);
}
