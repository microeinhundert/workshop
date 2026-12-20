#include "Probe/ProbeModel.h"

#include "GeometryScript/MeshBooleanFunctions.h"
#include "GeometryScript/MeshMaterialFunctions.h"
#include "GeometryScript/MeshModelingFunctions.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "Math/RotationMatrix.h"

#include "Finish.h"
#include "Kernel/TransientDynamicMesh.h"
#include "StageSpace.h"

namespace Perihelion::ProbeModel
{
	namespace
	{
		/** A length in metres, in centimetres as Geometry Script takes it. */
		float Centimetres(const double Metres)
		{
			return static_cast<float>(Metres * StageSpace::CentimetresPerMetre);
		}

		/** The options of a primitive in a finish, with a polygroup per face, so a bevel finds the edges between the faces. */
		FGeometryScriptPrimitiveOptions FinishOptions(const EFinish Finish)
		{
			FGeometryScriptPrimitiveOptions Options;
			Options.MaterialID = FinishMaterialId(Finish);
			Options.PolygroupMode = EGeometryScriptPrimitivePolygroupMode::PerFace;

			return Options;
		}

		/** Appends a box of a design size in a finish, standing on a place on the stage plan. */
		void AppendBox(const FTransientDynamicMesh& Mesh, const EFinish Finish, const FVector& PlanSize, const FVector& PlanBase)
		{
			const FVector Size = StageSpace::Size(PlanSize);
			const FTransform Place(StageSpace::Position(PlanBase));

			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Mesh.Get(), FinishOptions(Finish), Place, static_cast<float>(Size.X), static_cast<float>(Size.Y), static_cast<float>(Size.Z), 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Base, Mesh.Debug());
		}

		/** Appends a round tube of a radius in a finish between two points of the stage plan, capped at both ends. */
		void AppendTube(const FTransientDynamicMesh& Mesh, const EFinish Finish, const FVector& PlanFrom, const FVector& PlanTo, const double RadiusMetres, const int32 Sides)
		{
			const FVector From = StageSpace::Position(PlanFrom);
			const FVector Span = StageSpace::Position(PlanTo) - From;
			const FTransform Place(FRotationMatrix::MakeFromZ(Span).ToQuat(), From);

			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendCylinder(Mesh.Get(), FinishOptions(Finish), Place, Centimetres(RadiusMetres), static_cast<float>(Span.Size()), Sides, 0, true, EGeometryScriptPrimitiveOriginMode::Base, Mesh.Debug());
		}

		/**
		 * Bevels every edge between two faces by a distance, rounded over a number of steps, in a finish. Geometry Script infers a bevel's finish only along an edge whose two faces share
		 * one; a corner where three bevels meet takes the given one, which is otherwise material id 0.
		 */
		void Bevel(const FTransientDynamicMesh& Mesh, const EFinish Finish, const double Metres, const int32 Steps)
		{
			FGeometryScriptMeshBevelOptions Options;
			Options.BevelDistance = Centimetres(Metres);
			Options.bInferMaterialID = true;
			Options.SetMaterialID = FinishMaterialId(Finish);
			Options.Subdivisions = Steps;

			UGeometryScriptLibrary_MeshModelingFunctions::ApplyMeshPolygroupBevel(Mesh.Get(), Options, Mesh.Debug());
		}
	}

	void Deck(const FTransientDynamicMesh& Mesh)
	{
		AppendBox(Mesh, EFinish::Matte, FVector(60.0, 0.2, 50.0), FVector::ZeroVector);
		Bevel(Mesh, EFinish::Matte, 0.02, 2);
	}

	void LedWall(const FTransientDynamicMesh& Mesh)
	{
		const FVector TowardAudience = StageSpace::Direction(FVector(0.0, 0.0, 1.0));
		const FVector Up = StageSpace::Direction(FVector(0.0, 1.0, 0.0));
		const FTransform Facing(FRotationMatrix::MakeFromZY(TowardAudience, Up).ToQuat());

		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendRectangleXY(Mesh.Get(), FinishOptions(EFinish::WaveformScreen), Facing, Centimetres(26.0), Centimetres(17.0), 0, 0, Mesh.Debug());
	}

	void Pillar(const FTransientDynamicMesh& Mesh)
	{
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendCylinder(Mesh.Get(), FinishOptions(EFinish::BrushedAluminium), FTransform::Identity, Centimetres(0.4), Centimetres(6.0), 48, 0, true, EGeometryScriptPrimitiveOriginMode::Base, Mesh.Debug());
		Bevel(Mesh, EFinish::BrushedAluminium, 0.01, 2);
	}

	void Speaker(const FTransientDynamicMesh& Mesh)
	{
		AppendBox(Mesh, EFinish::CoatedBody, FVector(1.6, 3.0, 2.0), FVector::ZeroVector);
		Bevel(Mesh, EFinish::CoatedBody, 0.04, 3);

		// The slot is cut by a box in the grille's finish, which leaves its faces on the cut: the grille at the slot's back and around its edges.
		const FTransientDynamicMesh Slot;
		AppendBox(Slot, EFinish::PerforatedGrille, FVector(1.4, 2.7, 0.04), FVector(0.0, 0.15, 1.0));

		UGeometryScriptLibrary_MeshBooleanFunctions::ApplyMeshBoolean(Mesh.Get(), FTransform::Identity, Slot.Get(), FTransform::Identity, EGeometryScriptBooleanOperation::Subtract, {}, Mesh.Debug());

		if (const TOptional<FString> Error = Slot.Error())
		{
			UE::Geometry::AppendError(Mesh.Debug(), EGeometryScriptErrorType::OperationFailed, FText::FromString(*Error));
		}
	}

	void Truss(const FTransientDynamicMesh& Mesh)
	{
		constexpr double Length = 24.0;
		constexpr int32 Bays = 24;
		constexpr double Bay = Length / Bays;
		constexpr double ChordRadius = 0.036;
		constexpr double BraceRadius = 0.019;
		constexpr double CouplerRadius = 0.045;
		constexpr double CouplerLength = 0.06;

		// A chord's place in the section: its height and its depth from the truss's axis, metres.
		const FVector2D Chords[] = {{-0.26, -0.28}, {0.26, -0.28}, {0.26, 0.28}, {-0.26, 0.28}};
		const auto Node = [](const double Across, const FVector2D& Chord) {
			return FVector(Across, Chord.X, Chord.Y);
		};

		for (const FVector2D& Chord : Chords)
		{
			AppendTube(Mesh, EFinish::BrushedAluminium, Node(-Length / 2.0, Chord), Node(Length / 2.0, Chord), ChordRadius, 24);

			for (const double End : {-Length / 2.0, Length / 2.0})
			{
				AppendTube(Mesh, EFinish::BrushedAluminium, Node(End - CouplerLength / 2.0, Chord), Node(End + CouplerLength / 2.0, Chord), CouplerRadius, 24);
			}
		}

		// Each face spans two neighbouring chords: a zigzag of diagonals along it, and a member across it at each end.
		constexpr int32 Faces = UE_ARRAY_COUNT(Chords);

		for (int32 Face = 0; Face < Faces; ++Face)
		{
			const FVector2D& First = Chords[Face];
			const FVector2D& Second = Chords[(Face + 1) % Faces];

			for (int32 Index = 0; Index < Bays; ++Index)
			{
				const double Start = -Length / 2.0 + Index * Bay;
				const bool bRises = Index % 2 == 0;

				AppendTube(Mesh, EFinish::BrushedAluminium, Node(Start, bRises ? First : Second), Node(Start + Bay, bRises ? Second : First), BraceRadius, 12);
			}

			for (const double End : {-Length / 2.0, Length / 2.0})
			{
				AppendTube(Mesh, EFinish::BrushedAluminium, Node(End, First), Node(End, Second), BraceRadius, 12);
			}
		}

		UGeometryScriptLibrary_MeshBooleanFunctions::ApplyMeshSelfUnion(Mesh.Get(), {}, Mesh.Debug());

		// The union gives some of the triangles it makes where members meet material id 0, and no option names another: the truss is aluminium throughout.
		UGeometryScriptLibrary_MeshMaterialFunctions::ClearMaterialIDs(Mesh.Get(), FinishMaterialId(EFinish::BrushedAluminium), Mesh.Debug());
	}
}
