#include "Kernel/PlanModel.h"

#include "Algo/Find.h"
#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "GeometryScript/MeshBasicEditFunctions.h"
#include "GeometryScript/MeshModelingFunctions.h"
#include "GeometryScript/MeshNormalsFunctions.h"
#include "GeometryScript/MeshPolygroupFunctions.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "Math/InterpCurve.h"
#include "Parameterization/DynamicMeshUVEditor.h"
#include "UDynamicMesh.h"

#include "Kernel/TransientDynamicMesh.h"
#include "StageAssets.h"
#include "StageSpace.h"

namespace Perihelion
{
	namespace
	{
		/** The model's unit: the plan's metres are modelled as centimetres, the unit Geometry Script's tolerances are made for. */
		constexpr double Unit = StageSpace::CentimetresPerMetre;

		/** The angle beyond which a modelled edge is hard: its faces keep normals of their own, a rounded block rounds it and a turned piece keeps it. */
		constexpr float HardEdgeDegrees = 40.0f;

		/** A cable's sides: about one per 3 mm of its circumference, 8 to 16. */
		int32 CableSides(const double Radius)
		{
			return FMath::Clamp(FMath::CeilToInt32(UE_TWO_PI * Radius / 0.003), 8, 16);
		}

		/** A ring's sides around its tube: about one per 2 mm of the tube's circumference, 8 to 24. */
		int32 TubeSides(const double TubeRadius)
		{
			return FMath::Clamp(FMath::CeilToInt32(UE_TWO_PI * TubeRadius / 0.002), 8, 24);
		}

		FGeometryScriptPrimitiveOptions PrimitiveOptions(const int32 Material, const EGeometryScriptPrimitivePolygroupMode Polygroups = EGeometryScriptPrimitivePolygroupMode::PerFace)
		{
			FGeometryScriptPrimitiveOptions Options;
			Options.MaterialID = Material;
			Options.PolygroupMode = Polygroups;

			return Options;
		}

		/** A placement in the model's unit, its z axis along a direction. */
		FTransform AlongAxis(const FVector& Origin, const FVector& Axis)
		{
			return FTransform(FQuat::FindBetweenNormals(FVector::ZAxisVector, Axis.GetSafeNormal()), Origin * Unit);
		}

		/** A placement given in metres, carried into the model's unit. */
		FTransform InUnit(const FTransform& Placement)
		{
			return FTransform(Placement.GetRotation(), Placement.GetTranslation() * Unit, Placement.GetScale3D());
		}

		/** Gives every triangle of a mesh a material id: the revolve keeps none of its options'. */
		void SetMaterialId(UDynamicMesh& Mesh, const int32 Material)
		{
			Mesh.EditMesh([Material](UE::Geometry::FDynamicMesh3& Edited) {
				Edited.EnableAttributes();

				if (!Edited.Attributes()->HasMaterialID())
				{
					Edited.Attributes()->EnableMaterialID();
				}

				for (const int32 Triangle : Edited.TriangleIndicesItr())
				{
					Edited.Attributes()->GetMaterialID()->SetValue(Triangle, Material);
				}
			});
		}

		/** Stretches a mesh's texture coordinates to run from 0 to 1 along both axes. */
		void FitUvs(UDynamicMesh& Mesh)
		{
			Mesh.EditMesh([](UE::Geometry::FDynamicMesh3& Edited) {
				UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Edited.HasAttributes() ? Edited.Attributes()->PrimaryUV() : nullptr;

				if (!Uvs || Uvs->ElementCount() == 0)
				{
					return;
				}

				FBox2f Bounds(ForceInit);

				for (const int32 Element : Uvs->ElementIndicesItr())
				{
					Bounds += Uvs->GetElement(Element);
				}

				const FVector2f Size = Bounds.GetSize();
				const FVector2f Scale(Size.X > UE_KINDA_SMALL_NUMBER ? 1.0f / Size.X : 1.0f, Size.Y > UE_KINDA_SMALL_NUMBER ? 1.0f / Size.Y : 1.0f);

				for (const int32 Element : Uvs->ElementIndicesItr())
				{
					Uvs->SetElement(Element, (Uvs->GetElement(Element) - Bounds.Min) * Scale);
				}
			});
		}

		/** A smooth curve through control points, the engine's automatic (Catmull-Rom) curve sampled about a step apart along each span, the first and last points kept. */
		template <typename TCurve, typename TPoint, typename TVector> TArray<TVector> SmoothThrough(const TConstArrayView<TVector> Points, const double Step)
		{
			TArray<TVector> Smooth;

			if (Points.Num() < 3)
			{
				Smooth.Append(Points.GetData(), Points.Num());

				return Smooth;
			}

			TCurve Curve;

			for (int32 Index = 0; Index < Points.Num(); ++Index)
			{
				Curve.Points.Add(TPoint(Index, Points[Index], TVector::ZeroVector, TVector::ZeroVector, CIM_CurveAuto));
			}

			Curve.AutoSetTangents();

			for (int32 Span = 0; Span + 1 < Points.Num(); ++Span)
			{
				const int32 Samples = FMath::Max(2, FMath::CeilToInt32((Points[Span + 1] - Points[Span]).Size() / Step));

				for (int32 Sample = 0; Sample < Samples; ++Sample)
				{
					Smooth.Add(Curve.Eval(Span + static_cast<float>(Sample) / Samples));
				}
			}

			Smooth.Add(Points.Last());

			return Smooth;
		}
	}

	FPlanModel FPlanModel::ForStructure()
	{
		return FPlanModel({.FacetLength = 0.012, .MinSides = 12, .MaxSides = 48, .EdgeRounds = 2});
	}

	FPlanModel FPlanModel::ForProp()
	{
		return FPlanModel({.FacetLength = 0.005, .MinSides = 16, .MaxSides = 384, .EdgeRounds = 3});
	}

	FPlanModel::FPlanModel(const FPlanModelDetail& Detail) : Detail(Detail), Target(MakeUnique<FTransientDynamicMesh>()), Piece(MakeUnique<FTransientDynamicMesh>())
	{
		Target->Get()->EditMesh([](UE::Geometry::FDynamicMesh3& Mesh) {
			Mesh.EnableAttributes();
			Mesh.Attributes()->EnableMaterialID();
		});
	}

	FPlanModel::~FPlanModel() = default;
	FPlanModel::FPlanModel(FPlanModel&&) = default;
	FPlanModel& FPlanModel::operator=(FPlanModel&&) = default;

	int32 FPlanModel::SidesFor(const double Radius) const
	{
		const int32 Facets = FMath::CeilToInt32(UE_TWO_PI * Radius / Detail.FacetLength);

		return FMath::Clamp(FMath::DivideAndRoundUp(Facets, 4) * 4, Detail.MinSides, Detail.MaxSides);
	}

	void FPlanModel::AddPiece(const FTransform& Placement)
	{
		FitUvs(*Piece->Get());
		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target->Get(), Piece->Get(), Placement, false, FGeometryScriptAppendMeshOptions(), Target->Debug());
		Piece->Get()->Reset();
	}

	void FPlanModel::Block(const FVector& Centre, const FVector& Size, const double EdgeRadius, const int32 Material, const FQuat& Rotation)
	{
		const double Radius = FMath::Max(0.0, FMath::Min(EdgeRadius, 0.45 * Size.GetMin()));
		const FString Key = FString::Printf(TEXT("%.5f %.5f %.5f %.5f %d"), Size.X, Size.Y, Size.Z, Radius, Material);
		TUniquePtr<FTransientDynamicMesh>* Made = Blocks.Find(Key);

		if (!Made)
		{
			TUniquePtr<FTransientDynamicMesh> NewBlock = MakeUnique<FTransientDynamicMesh>();
			UDynamicMesh* const Box = NewBlock->Get();
			const FVector Dimensions = Size * Unit;

			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Box, PrimitiveOptions(Material), FTransform::Identity, Dimensions.X, Dimensions.Y, Dimensions.Z, 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Center, Target->Debug());

			if (Radius > 0.0)
			{
				UGeometryScriptLibrary_MeshPolygroupFunctions::ComputePolygroupsFromAngleThreshold(Box, FGeometryScriptGroupLayer(), HardEdgeDegrees, 2, Target->Debug());

				// The bevel infers the new faces' material id from their neighbours and falls back to the one it is given where three faces meet.
				FGeometryScriptMeshBevelOptions Bevel;
				Bevel.BevelDistance = Radius * Unit;
				Bevel.Subdivisions = Detail.EdgeRounds;
				Bevel.RoundWeight = 1.0f;
				Bevel.bInferMaterialID = true;
				Bevel.SetMaterialID = Material;
				UGeometryScriptLibrary_MeshModelingFunctions::ApplyMeshPolygroupBevel(Box, Bevel, Target->Debug());

				FGeometryScriptSplitNormalsOptions Split;
				Split.OpeningAngleDeg = HardEdgeDegrees;
				UGeometryScriptLibrary_MeshNormalsFunctions::ComputeSplitNormals(Box, Split, FGeometryScriptCalculateNormalsOptions(), Target->Debug());
			}

			// Each face's texture coordinates run from 0 to 1 across it, u across and v down as a screen's content reads. The box projection over the block's own box, from its centre, puts every
			// face within -0.5 to 0.5 whichever way it mirrors the face (it flips the faces that look down an axis), with v up the faces toward and away from the audience: a half lifts u into 0
			// to 1, and v is turned over.
			Box->EditMesh([&Dimensions](UE::Geometry::FDynamicMesh3& Edited) {
				TArray<int32> Triangles;

				for (const int32 Triangle : Edited.TriangleIndicesItr())
				{
					Triangles.Add(Triangle);
				}

				UE::Geometry::FDynamicMeshUVEditor Editor(&Edited, 0, true);
				Editor.SetTriangleUVsFromBoxProjection(Triangles, [](const FVector3d& Position) {
					return Position;
				}, UE::Geometry::FFrame3d(), Dimensions, 2);

				UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Editor.GetOverlay();

				for (const int32 Element : Uvs->ElementIndicesItr())
				{
					const FVector2f Uv = Uvs->GetElement(Element);
					Uvs->SetElement(Element, FVector2f(Uv.X + 0.5f, 0.5f - Uv.Y));
				}
			});
			Made = &Blocks.Add(Key, MoveTemp(NewBlock));
		}

		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target->Get(), (*Made)->Get(), FTransform(Rotation, Centre * Unit), false, FGeometryScriptAppendMeshOptions(), Target->Debug());
	}

	void FPlanModel::Rod(const FVector& Start, const FVector& End, const double Radius, const int32 Material, const int32 Sides)
	{
		const FVector Span = End - Start;
		const int32 Segments = FMath::Max(1, FMath::CeilToInt32(Span.Size() / Detail.SegmentLength));

		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendCylinder(
			Piece->Get(), PrimitiveOptions(Material), FTransform::Identity, Radius * Unit, Span.Size() * Unit, Sides > 0 ? Sides : SidesFor(Radius), Segments - 1, true, EGeometryScriptPrimitiveOriginMode::Base, Target->Debug());
		AddPiece(AlongAxis(Start, Span));
	}

	void FPlanModel::Drum(const FVector& Centre, const FVector& Axis, const double Radius, const double Thickness, const double EdgeRadius, const int32 Material, const int32 Sides)
	{
		const double Half = 0.5 * Thickness;
		const double Round = FMath::Min(EdgeRadius, 0.45 * FMath::Min(Thickness, Radius));
		TArray<FVector2D> Profile;

		if (Round <= 0.0)
		{
			Profile = {FVector2D(Radius, -Half), FVector2D(Radius, Half)};
		}
		else
		{
			for (int32 Step = 0; Step <= Detail.EdgeRounds + 1; ++Step)
			{
				const double Angle = UE_HALF_PI * Step / (Detail.EdgeRounds + 1);
				Profile.Add(FVector2D(Radius - Round + Round * FMath::Sin(Angle), -Half + Round - Round * FMath::Cos(Angle)));
			}

			for (int32 Step = 0; Step <= Detail.EdgeRounds + 1; ++Step)
			{
				const double Angle = UE_HALF_PI * Step / (Detail.EdgeRounds + 1);
				Profile.Add(FVector2D(Radius - Round + Round * FMath::Cos(Angle), Half - Round + Round * FMath::Sin(Angle)));
			}
		}

		for (FVector2D& Point : Profile)
		{
			Point *= Unit;
		}

		FGeometryScriptRevolveOptions Revolve;
		Revolve.bHardNormals = true;
		Revolve.HardNormalAngle = HardEdgeDegrees;
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendRevolvePath(Piece->Get(), PrimitiveOptions(Material), FTransform::Identity, Profile, Revolve, Sides > 0 ? Sides : SidesFor(Radius), true, Target->Debug());
		SetMaterialId(*Piece->Get(), Material);
		AddPiece(AlongAxis(Centre, Axis));
	}

	void FPlanModel::Ring(const FVector& Centre, const FVector& Axis, const double Radius, const double TubeRadius, const int32 Material)
	{
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendTorus(
			Piece->Get(), PrimitiveOptions(Material), FTransform::Identity, FGeometryScriptRevolveOptions(), Radius * Unit, TubeRadius * Unit, SidesFor(Radius), TubeSides(TubeRadius), EGeometryScriptPrimitiveOriginMode::Center, Target->Debug());
		AddPiece(AlongAxis(Centre, Axis));
	}

	void FPlanModel::Turned(const FVector& Base, const FVector& Axis, const TConstArrayView<FVector2D> Profile, const int32 Material, const int32 Sides)
	{
		TArray<FVector2D> Path;
		double Radius = 0.0;

		for (const FVector2D& Point : Profile)
		{
			Path.Add(Point * Unit);
			Radius = FMath::Max(Radius, Point.X);
		}

		FGeometryScriptRevolveOptions Revolve;
		Revolve.bHardNormals = true;
		Revolve.HardNormalAngle = HardEdgeDegrees;
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendRevolvePath(Piece->Get(), PrimitiveOptions(Material), FTransform::Identity, Path, Revolve, Sides > 0 ? Sides : SidesFor(Radius), false, Target->Debug());
		SetMaterialId(*Piece->Get(), Material);
		AddPiece(AlongAxis(Base, Axis));
	}

	void FPlanModel::Cable(const TConstArrayView<FVector> Points, const double Radius, const int32 Material)
	{
		const TArray<FVector> Curve = SmoothThrough<FInterpCurveVector, FInterpCurvePointVector>(Points, FMath::Max(4.0 * Radius, 0.01));
		const int32 Count = CableSides(Radius);
		TArray<FTransform> Path;
		TArray<FVector2D> Section;

		for (const FVector& Point : Curve)
		{
			Path.Add(FTransform(Point * Unit));
		}

		for (int32 Side = 0; Side < Count; ++Side)
		{
			const double Angle = UE_TWO_PI * Side / Count;
			Section.Add(FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)) * Radius * Unit);
		}

		// A miter limit above 1 has the sweep turn each section square to the curve, without twisting it.
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendSweepPolygon(Piece->Get(), PrimitiveOptions(Material, EGeometryScriptPrimitivePolygroupMode::SingleGroup), FTransform::Identity, Section, Path, false, true, 1.0f, 1.0f, 0.0f, 1.5f, Target->Debug());
		AddPiece(FTransform::Identity);
	}

	void FPlanModel::Plane(const FVector2D& Size, const FTransform& Placement, const int32 Material, const int32 StepsAcross, const int32 StepsUp)
	{
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendRectangleXY(Piece->Get(), PrimitiveOptions(Material, EGeometryScriptPrimitivePolygroupMode::SingleGroup), FTransform::Identity, Size.X * Unit, Size.Y * Unit, StepsAcross, StepsUp, Target->Debug());

		// The rectangle's v runs up its height; a screen's content reads it down.
		Piece->Get()->EditMesh([](UE::Geometry::FDynamicMesh3& Edited) {
			UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Edited.Attributes()->PrimaryUV();

			for (const int32 Element : Uvs->ElementIndicesItr())
			{
				const FVector2f Uv = Uvs->GetElement(Element);
				Uvs->SetElement(Element, FVector2f(Uv.X, -Uv.Y));
			}
		});

		AddPiece(InUnit(Placement));
	}

	void FPlanModel::Append(const FPlanModel& Other, const FTransform& Placement)
	{
		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target->Get(), Other.Target->Get(), InUnit(Placement), false, FGeometryScriptAppendMeshOptions(), Target->Debug());
	}

	void FPlanModel::Reshape(const TFunctionRef<void(UE::Geometry::FDynamicMesh3&)> Change)
	{
		Target->Get()->EditMesh([&Change](UE::Geometry::FDynamicMesh3& Mesh) {
			Change(Mesh);
		});
	}

	const UE::Geometry::FDynamicMesh3& FPlanModel::Mesh() const
	{
		return Target->Get()->GetMeshRef();
	}

	UE::Geometry::FDynamicMesh3 FPlanModel::InWorld(const TConstArrayView<FMeshSlot> SlotsByMaterialId) const
	{
		UE::Geometry::FDynamicMesh3 World(Mesh());
		const UE::Geometry::FDynamicMeshMaterialAttribute* const MaterialIds = World.Attributes()->GetMaterialID();
		TArray<int32> Surfaces;

		for (const int32 Triangle : World.TriangleIndicesItr())
		{
			const int32 MaterialId = MaterialIds->GetValue(Triangle);

			if (SlotsByMaterialId.IsValidIndex(MaterialId) && Algo::Find(StageAssets::SurfaceMaterials, SlotsByMaterialId[MaterialId].Material))
			{
				Surfaces.Add(Triangle);
			}
		}

		if (!Surfaces.IsEmpty())
		{
			// A surface's patterns are sized in metres: its texture coordinates are the plan's metres, on the box face it faces most.
			UE::Geometry::FDynamicMeshUVEditor Editor(&World, 0, true);
			Editor.SetTriangleUVsFromBoxProjection(Surfaces, [](const FVector3d& Position) {
				return Position;
			}, UE::Geometry::FFrame3d(), FVector3d(Unit), 2);
		}

		for (const int32 Vertex : World.VertexIndicesItr())
		{
			World.SetVertex(Vertex, StageSpace::Direction(World.GetVertex(Vertex)));
		}

		UE::Geometry::FDynamicMeshNormalOverlay* const Normals = World.Attributes()->PrimaryNormals();

		for (const int32 Element : Normals->ElementIndicesItr())
		{
			Normals->SetElement(Element, FVector3f(StageSpace::Direction(FVector(Normals->GetElement(Element)))));
		}

		// The carry into Unreal's axes mirrors the space, which turns every triangle inside out; the normals were carried already.
		World.ReverseOrientation(false);

		return World;
	}

	TOptional<FString> FPlanModel::Error() const
	{
		return Target->Error();
	}

	TArray<FVector2D> FPlanModel::SmoothProfile(const TConstArrayView<FVector2D> Points, const double Step)
	{
		return SmoothThrough<FInterpCurveVector2D, FInterpCurvePointVector2D>(Points, Step);
	}

	FQuat FPlanModel::Turn(const FVector& Axis, const double Degrees)
	{
		return FQuat(Axis, FMath::DegreesToRadians(Degrees));
	}
}
