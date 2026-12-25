#include "Tests/MeshFacts.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"

#include "Kernel/PlanModel.h"
#include "StageSpace.h"

namespace Perihelion::MeshFacts
{
	FBox PlanBounds(const FPlanModel& Model)
	{
		const UE::Geometry::FAxisAlignedBox3d Bounds = Model.Mesh().GetBounds();

		return FBox(Bounds.Min / StageSpace::CentimetresPerMetre, Bounds.Max / StageSpace::CentimetresPerMetre);
	}

	int32 TrianglesFacingAgainstNormals(const UE::Geometry::FDynamicMesh3& Mesh)
	{
		const UE::Geometry::FDynamicMeshNormalOverlay* const Normals = Mesh.Attributes()->PrimaryNormals();
		int32 Against = 0;

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			const UE::Geometry::FIndex3i Corners = Normals->GetTriangle(Triangle);
			const FVector3d Normal = FVector3d(Normals->GetElement(Corners.A) + Normals->GetElement(Corners.B) + Normals->GetElement(Corners.C));

			Against += Mesh.GetTriNormal(Triangle).Dot(Normal) <= 0.0 ? 1 : 0;
		}

		return Against;
	}

	TArray<int32> MaterialIds(const UE::Geometry::FDynamicMesh3& Mesh)
	{
		TArray<int32> Ids;

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			Ids.AddUnique(Mesh.Attributes()->GetMaterialID()->GetValue(Triangle));
		}

		Ids.Sort();

		return Ids;
	}

	int32 VerticesNearLine(const FPlanModel& Model, const FVector& From, const FVector& To, const double Distance)
	{
		const UE::Geometry::FDynamicMesh3& Mesh = Model.Mesh();
		int32 Near = 0;

		for (const int32 Vertex : Mesh.VertexIndicesItr())
		{
			const FVector Point = Mesh.GetVertex(Vertex) / StageSpace::CentimetresPerMetre;

			Near += FMath::PointDistToSegment(Point, From, To) < Distance ? 1 : 0;
		}

		return Near;
	}
}
