#include "Crowd/People/FormMesher.h"

#include "Async/ParallelFor.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "Generators/MarchingCubes.h"
#include "GeometryScript/MeshRemeshFunctions.h"
#include "GeometryScript/MeshSimplifyFunctions.h"
#include "Logging/StructuredLog.h"
#include "UDynamicMesh.h"

#include "Crowd/People/SampledForm.h"
#include "Kernel/TransientDynamicMesh.h"
#include "PerihelionGenerateLog.h"

namespace Perihelion::FormMesher
{
	using UE::Geometry::FDynamicMesh3;

	namespace
	{
		/**
		 * Whether two meshes are the same to the last bit, vertex by vertex and triangle by triangle.
		 */
		bool IsSame(const FDynamicMesh3& First, const FDynamicMesh3& Second)
		{
			bool bIsSame = First.MaxVertexID() == Second.MaxVertexID() && First.MaxTriangleID() == Second.MaxTriangleID();

			for (int32 Vertex = 0; bIsSame && Vertex < First.MaxVertexID(); ++Vertex)
			{
				bIsSame = First.IsVertex(Vertex) == Second.IsVertex(Vertex) && (!First.IsVertex(Vertex) || First.GetVertex(Vertex) == Second.GetVertex(Vertex));
			}

			for (int32 Triangle = 0; bIsSame && Triangle < First.MaxTriangleID(); ++Triangle)
			{
				bIsSame = First.IsTriangle(Triangle) == Second.IsTriangle(Triangle) && (!First.IsTriangle(Triangle) || First.GetTriangle(Triangle) == Second.GetTriangle(Triangle));
			}

			return bIsSame;
		}

		/**
		 * What two runs of one step in a row agree on. The engine's own steps give another mesh once in some thirty
		 * people, with nothing different in what they are given, and the Generator has to write the same person every
		 * time.
		 */
		FDynamicMesh3 Agreed(const TCHAR* const Step, const TFunctionRef<FDynamicMesh3()>& Make)
		{
			constexpr int32 MostRuns = 8;
			FDynamicMesh3 Mesh = Make();

			for (int32 Run = 1; Run < MostRuns; ++Run)
			{
				FDynamicMesh3 Again = Make();

				if (IsSame(Mesh, Again))
				{
					break;
				}

				UE_LOGFMT(LogPerihelionGenerate, Display, "A form {Step} otherwise in run {Run} than in the one before: it is run again.", Step, Run + 1);
				Mesh = MoveTemp(Again);
			}

			return Mesh;
		}

		/**
		 * The surface of a form as marching cubes find it between its samples at their corners; `Settle` lays it onto
		 * the form itself.
		 */
		FDynamicMesh3 March(const FForm& Form, const FBox& Bounds, const double CellSize)
		{
			const FSampledForm Sampled(Form, Bounds, CellSize);
			UE::Geometry::FMarchingCubes Cubes;
			Cubes.Implicit = [&Sampled](const FVector Point) {
				return Sampled.Distance(Point);
			};
			Cubes.Bounds = UE::Geometry::FAxisAlignedBox3d(Bounds.Min, Bounds.Max);
			Cubes.CubeSize = CellSize;
			// In parallel the cubes number their vertices in whichever order the threads come by, and no two runs
			// would write the same mesh: only the form is sampled in parallel.
			Cubes.bParallelCompute = false;

			// The engine's cubes wind their triangles to face where the form is below 0, which is inside.
			FDynamicMesh3 Mesh(&Cubes.Generate());
			Mesh.ReverseOrientation(false);

			return Mesh;
		}

		/**
		 * The farthest a vertex moves at once as it settles, centimetres.
		 */
		constexpr double LongestStep = 0.5;

		/**
		 * Moves every vertex that asks for it onto the surface where a function is 0, along the function's slope.
		 */
		void Settle(FDynamicMesh3& Mesh, const FForm& Onto, const TFunctionRef<bool(int32 Vertex)>& IsAsked)
		{
			TArray<FVector> Settled;
			Settled.SetNumUninitialized(Mesh.MaxVertexID());
			ParallelFor(Mesh.MaxVertexID(), [&](const int32 Vertex) {
				if (!Mesh.IsVertex(Vertex))
				{
					return;
				}

				FVector At = Mesh.GetVertex(Vertex);

				for (int32 Step = 0; Step < 3 && IsAsked(Vertex); ++Step)
				{
					// A function that is no true distance everywhere may ask for a leap: a vertex goes a short way at
					// a time and stays near its neighbours.
					At -= Facing(Onto, At) * FMath::Clamp(Onto(At), -LongestStep, LongestStep);
				}

				Settled[Vertex] = At;
			});

			for (const int32 Vertex : Mesh.VertexIndicesItr())
			{
				Mesh.SetVertex(Vertex, Settled[Vertex]);
			}
		}

		/**
		 * Edits a mesh with Geometry Script, which works on a mesh object of its own.
		 */
		void Script(FDynamicMesh3& Mesh, const TFunctionRef<void(UDynamicMesh* Target, UGeometryScriptDebug* Debug)>& Edit)
		{
			const FTransientDynamicMesh Edited;
			Edited.Get()->SetMesh(MoveTemp(Mesh));
			Edit(Edited.Get(), Edited.Debug());
			const TOptional<FString> Error = Edited.Error();
			checkf(!Error, TEXT("A form's mesh cannot be edited: %s"), **Error);
			Mesh = Edited.Get()->GetMeshRef();
			Mesh.CompactInPlace();
		}
	}

	FVector Facing(const FForm& Form, const FVector& Point)
	{
		constexpr double Step = 0.02;

		return FVector(Form(Point + FVector(Step, 0.0, 0.0)) - Form(Point - FVector(Step, 0.0, 0.0)), Form(Point + FVector(0.0, Step, 0.0)) - Form(Point - FVector(0.0, Step, 0.0)), Form(Point + FVector(0.0, 0.0, Step)) - Form(Point - FVector(0.0, 0.0, Step)))
			.GetSafeNormal();
	}

	FDynamicMesh3 Closed(const FForm& Form, const FBox& Bounds, const double CellSize, const int32 Triangles)
	{
		FDynamicMesh3 Mesh = Agreed(TEXT("marched"), [&]() {
			return March(Form, Bounds, CellSize);
		});
		Thin(Mesh, Triangles);
		Settle(Mesh, Form, [](const int32 /*Vertex*/) {
			return true;
		});
		ShadeAs(Mesh, Form);

		return Mesh;
	}

	FDynamicMesh3 Sheet(const FForm& Form, const FForm& Cut, const FBox& Bounds, const double EdgeLength)
	{
		FDynamicMesh3 Mesh = March(Form, Bounds, EdgeLength);
		TArray<int32> Away;

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			if (Cut(Mesh.GetTriCentroid(Triangle)) > 0.0)
			{
				Away.Add(Triangle);
			}
		}

		for (const int32 Triangle : Away)
		{
			Mesh.RemoveTriangle(Triangle);
		}

		Mesh.CompactInPlace();

		/**
		 * Brings the borders onto the cut and everything onto the form, by turns.
		 */
		const auto Trim = [&]() {
			for (int32 Turn = 0; Turn < 3; ++Turn)
			{
				Settle(Mesh, Cut, [&Mesh](const int32 Vertex) {
					return Mesh.IsBoundaryVertex(Vertex);
				});
				Settle(Mesh, Form, [](const int32 /*Vertex*/) {
					return true;
				});
			}
		};

		Trim();
		Script(Mesh, [EdgeLength](UDynamicMesh* const Target, UGeometryScriptDebug* const Debug) {
			FGeometryScriptRemeshOptions Options;
			Options.bDiscardAttributes = true;
			Options.SmoothingType = EGeometryScriptRemeshSmoothingType::Uniform;
			FGeometryScriptUniformRemeshOptions Uniform;
			Uniform.TargetType = EGeometryScriptUniformRemeshTargetType::TargetEdgeLength;
			Uniform.TargetEdgeLength = static_cast<float>(EdgeLength);
			UGeometryScriptLibrary_RemeshingFunctions::ApplyUniformRemesh(Target, Options, Uniform, Debug);
		});
		Trim();

		return Mesh;
	}

	void Thin(FDynamicMesh3& Mesh, const int32 Triangles)
	{
		Mesh.DiscardAttributes();

		if (Mesh.TriangleCount() > Triangles)
		{
			Mesh = Agreed(TEXT("thinned"), [&Mesh, Triangles]() {
				FDynamicMesh3 Thinned = Mesh;
				Script(Thinned, [Triangles](UDynamicMesh* const Target, UGeometryScriptDebug* const Debug) {
					FGeometryScriptSimplifyMeshOptions Options;
					Options.Method = EGeometryScriptRemoveMeshSimplificationType::StandardQEM;
					UGeometryScriptLibrary_MeshSimplifyFunctions::ApplySimplifyToTriangleCount(Target, Triangles, Options, Debug);
				});

				return Thinned;
			});
		}
	}

	void Refine(FDynamicMesh3& Mesh, const FForm& Form, const double EdgeLength, const TFunctionRef<bool(const FVector& Point)>& IsFine)
	{
		Mesh.DiscardAttributes();
		constexpr int32 MostPasses = 4;
		int32 Split = 1;

		for (int32 Pass = 0; Pass < MostPasses && Split > 0; ++Pass)
		{
			Split = 0;

			for (int32 Edge = 0, End = Mesh.MaxEdgeID(); Edge < End; ++Edge)
			{
				FVector Ends[2];

				if (!Mesh.IsEdge(Edge) || !Mesh.GetEdgeV(Edge, Ends[0], Ends[1]) || FVector::Distance(Ends[0], Ends[1]) <= EdgeLength || !IsFine(0.5 * (Ends[0] + Ends[1])))
				{
					continue;
				}

				FDynamicMesh3::FEdgeSplitInfo Made;

				if (Mesh.SplitEdge(Edge, Made) == UE::Geometry::EMeshResult::Ok)
				{
					const FVector At = Mesh.GetVertex(Made.NewVertex);
					Mesh.SetVertex(Made.NewVertex, At - Facing(Form, At) * FMath::Clamp(Form(At), -LongestStep, LongestStep));
					++Split;
				}
			}
		}

		Mesh.CompactInPlace();
		ShadeAs(Mesh, Form);
	}

	void ShadeAs(FDynamicMesh3& Mesh, const FForm& Form)
	{
		check(Mesh.IsCompact());
		Mesh.EnableAttributes();
		UE::Geometry::FDynamicMeshNormalOverlay& Normals = *Mesh.Attributes()->PrimaryNormals();
		Normals.ClearElements();
		TArray<FVector3f> Facings;
		Facings.SetNumUninitialized(Mesh.VertexCount());
		ParallelFor(Mesh.VertexCount(), [&](const int32 Vertex) {
			Facings[Vertex] = FVector3f(Facing(Form, Mesh.GetVertex(Vertex)));
		});

		// One element per vertex, in the vertices' order, so a triangle's vertices name its elements too.
		for (const FVector3f& Each : Facings)
		{
			Normals.AppendElement(Each);
		}

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			Normals.SetTriangle(Triangle, Mesh.GetTriangle(Triangle));
		}
	}
}
