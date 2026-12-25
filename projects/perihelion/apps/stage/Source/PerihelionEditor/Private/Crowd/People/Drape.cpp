#include "Crowd/People/Drape.h"

#include "Async/ParallelFor.h"
#include "Chaos/PBDEvolution.h"
#include "Chaos/TriangleMesh.h"
#include "Chaos/XPBDBendingConstraints.h"
#include "Chaos/XPBDSpringConstraints.h"

#include "Crowd/People/SampledForm.h"

namespace Perihelion::Drape
{
	using namespace Chaos::Softs;
	using UE::Geometry::FDynamicMesh3;

	namespace
	{
		/**
		 * The solver's steps a second.
		 */
		constexpr int32 StepsPerSecond = 240;

		/**
		 * How often a step passes over the cloth's threads.
		 */
		constexpr int32 PassesPerStep = 6;

		/**
		 * The share of its speed the cloth loses in a sixtieth of a second to the air and its own fibres.
		 */
		constexpr float Damping = 0.06f;

		/**
		 * The cells the body's form is read from while the cloth falls, centimetres.
		 */
		constexpr double CellSize = 0.8;

		/**
		 * How hard the threads are to stretch, in the solver's own unit: cloth gives by a few per mille.
		 */
		constexpr float ThreadStiffness = 1.0e5f;
	}

	void Hang(FDynamicMesh3& Sheet, const TConstArrayView<FVector> Pattern, const FormMesher::FForm& Body, const FBox& Bounds, const FCloth& Cloth)
	{
		check(Sheet.IsCompact() && Pattern.Num() == Sheet.VertexCount());
		const FSampledForm Sampled(Body, Bounds, CellSize);
		const int32 Count = Sheet.VertexCount();
		TArray<double> Areas;
		Areas.SetNumZeroed(Count);
		TArray<Chaos::TVec3<int32>> Triangles;

		for (const int32 Triangle : Sheet.TriangleIndicesItr())
		{
			const UE::Geometry::FIndex3i Corners = Sheet.GetTriangle(Triangle);
			Triangles.Add(Chaos::TVec3<int32>(Corners.A, Corners.B, Corners.C));

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				Areas[Corners[Corner]] += Sheet.GetTriArea(Triangle) / 3.0;
			}
		}

		FPBDEvolution Evolution(FSolverParticles(), FSolverCollisionParticles(), {}, PassesPerStep, 0.0f, 0.0f, 0.0f, Damping);
		Evolution.AddParticleRange(Count, 0, true);
		FSolverParticles& Particles = Evolution.Particles();
		TArray<FSolverVec3> Threaded;

		for (int32 Vertex = 0; Vertex < Count; ++Vertex)
		{
			const FSolverVec3 At(Sheet.GetVertex(Vertex));
			const float Mass = static_cast<float>(FMath::Max(Areas[Vertex] * 1.0e-4 * Cloth.Weight, 1.0e-6));
			Particles.SetX(Vertex, At);
			Particles.SetP(Vertex, At);
			Particles.V(Vertex) = FSolverVec3::ZeroVector;
			Particles.Acceleration(Vertex) = FSolverVec3::ZeroVector;
			Particles.M(Vertex) = Mass;
			Particles.InvM(Vertex) = 1.0f / Mass;
			Particles.PAndInvM(Vertex).InvM = 1.0f / Mass;
			Threaded.Add(FSolverVec3(Pattern[Vertex]));
		}

		const TConstArrayView<Chaos::FRealSingle> Even;
		const FSolverVec2 Stiffness(static_cast<float>(Cloth.Stiffness));
		const Chaos::FTriangleMesh Surface(CopyTemp(Triangles));
		FXPBDSpringConstraints Threads(Particles, 0, Count, Triangles, Even, Even, FSolverVec2(ThreadStiffness), FSolverVec2(0.0f));
		Threads.ResetRestLengths(Threaded);
		FXPBDBendingConstraints Bends(
			Particles, 0, Count, Surface.GetUniqueAdjacentElements(), Even, Even, Even, Even, Even, Stiffness, FSolverVec2(0.0f), Stiffness, FSolverVec2(0.0f), FSolverVec2(0.0f), FXPBDBendingConstraints::ERestAngleConstructionType::Use3DRestAngles);

		const int32 Start = Evolution.AddConstraintInitRange(1, true);
		Evolution.ConstraintInits()[Start] = [&](FSolverParticles& Of, const FSolverReal Dt) {
			Threads.Init();
			Threads.ApplyProperties(Dt, PassesPerStep);
			Bends.Init(Of);
			Bends.ApplyProperties(Dt, PassesPerStep);
		};

		const int32 Rule = Evolution.AddConstraintRuleRange(1, true);
		Evolution.ConstraintRules()[Rule] = [&](FSolverParticles& Of, const FSolverReal Dt) {
			Threads.Apply(Of, Dt);
			Bends.Apply(Of, Dt);
			// The body holds the cloth up, and grips what slides over it.
			ParallelFor(Count, [&](const int32 Vertex) {
				const FVector At(Of.GetP(Vertex));
				const double Inside = Cloth.Thickness - Sampled.Distance(At);

				if (Inside > 0.0)
				{
					const FVector Out = Sampled.Out(At);
					const FVector Slide = FVector::VectorPlaneProject(At - FVector(Of.GetX(Vertex)), Out);
					Of.SetP(Vertex, FSolverVec3(At + Out * Inside - Slide * (At.Z > Cloth.GripFrom ? Cloth.Grip : 0.0)));
				}
			});
		};

		for (int32 Step = 0; Step < FMath::RoundToInt32(Cloth.Seconds * StepsPerSecond); ++Step)
		{
			Evolution.AdvanceOneTimeStep(1.0f / StepsPerSecond);
		}

		for (int32 Vertex = 0; Vertex < Count; ++Vertex)
		{
			Sheet.SetVertex(Vertex, FVector(Particles.GetX(Vertex)));
		}
	}
}
