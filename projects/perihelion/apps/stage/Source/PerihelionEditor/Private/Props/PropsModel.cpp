#include "Props/PropsModel.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "GeometryScript/MeshBasicEditFunctions.h"
#include "GeometryScript/MeshModelingFunctions.h"
#include "GeometryScript/MeshNormalsFunctions.h"
#include "GeometryScript/MeshPolygroupFunctions.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "UDynamicMesh.h"
#include "UObject/Package.h"

#include "StageSpace.h"

namespace Perihelion
{
	namespace
	{
		/** The model's unit: Geometry Script's tolerances (such as the revolve's weld of points within 0.1 of its axis) are made for centimetres, so the plan's metres are modelled as centimetres. */
		constexpr double Unit = StageSpace::CentimetresPerMetre;

		/** The angle beyond which a modelled edge is hard: its faces keep normals of their own, and a rounded piece rounds it. */
		constexpr float HardEdgeDegrees = 40.0f;

		/** The rounds of a rounded edge, beyond the bevel's first face. */
		constexpr int32 EdgeRounds = 3;

		UDynamicMesh* NewMesh()
		{
			return NewObject<UDynamicMesh>(GetTransientPackage());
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

		/** Splits a mesh's normals at its hard edges, keeping them smooth across the rest. */
		void SplitNormals(UDynamicMesh& Mesh)
		{
			FGeometryScriptSplitNormalsOptions SplitOptions;
			SplitOptions.OpeningAngleDeg = HardEdgeDegrees;
			UGeometryScriptLibrary_MeshNormalsFunctions::ComputeSplitNormals(&Mesh, SplitOptions, FGeometryScriptCalculateNormalsOptions());
		}

		/** Revolves a profile into a mesh of its own and gives every triangle the material id: the revolve keeps no material id of its options. */
		UDynamicMesh* Revolve(const TArray<FVector2D>& Profile, const int32 Material, const int32 Sides, const bool bIsCapped)
		{
			UDynamicMesh* const Piece = NewMesh();
			FGeometryScriptRevolveOptions Options;
			Options.bHardNormals = true;
			Options.HardNormalAngle = HardEdgeDegrees;
			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendRevolvePath(Piece, PrimitiveOptions(Material), FTransform::Identity, Profile, Options, Sides, bIsCapped);
			Piece->EditMesh([Material](UE::Geometry::FDynamicMesh3& Mesh) {
				Mesh.EnableAttributes();

				if (!Mesh.Attributes()->HasMaterialID())
				{
					Mesh.Attributes()->EnableMaterialID();
				}

				for (const int32 Triangle : Mesh.TriangleIndicesItr())
				{
					Mesh.Attributes()->GetMaterialID()->SetValue(Triangle, Material);
				}
			});
			return Piece;
		}

		/** Catmull-Rom's point between the middle two of four. */
		template <typename TVector> TVector CatmullRom(const TVector& P0, const TVector& P1, const TVector& P2, const TVector& P3, const double T)
		{
			const double T2 = T * T;
			const double T3 = T2 * T;
			return 0.5 * (2.0 * P1 + (P2 - P0) * T + (2.0 * P0 - 5.0 * P1 + 4.0 * P2 - P3) * T2 + (3.0 * P1 - P0 - 3.0 * P2 + P3) * T3);
		}

		template <typename TVector> TArray<TVector> SmoothThrough(const TConstArrayView<TVector> Points, const double Step)
		{
			TArray<TVector> Curve;

			if (Points.Num() < 3)
			{
				Curve.Append(Points.GetData(), Points.Num());
				return Curve;
			}

			for (int32 Segment = 0; Segment + 1 < Points.Num(); ++Segment)
			{
				const TVector& P0 = Points[FMath::Max(Segment - 1, 0)];
				const TVector& P1 = Points[Segment];
				const TVector& P2 = Points[Segment + 1];
				const TVector& P3 = Points[FMath::Min(Segment + 2, Points.Num() - 1)];
				const int32 Samples = FMath::Max(2, FMath::CeilToInt32((P2 - P1).Size() / Step));

				for (int32 Sample = 0; Sample < Samples; ++Sample)
				{
					Curve.Add(CatmullRom(P0, P1, P2, P3, static_cast<double>(Sample) / Samples));
				}
			}

			Curve.Add(Points.Last());
			return Curve;
		}
	}

	FPropsModel::FPropsModel() : Target(NewMesh())
	{
	}

	UDynamicMesh& FPropsModel::Mesh() const
	{
		return *Target;
	}

	int32 FPropsModel::Segments(const double Radius)
	{
		const int32 Facets = FMath::CeilToInt32(UE_TWO_PI * Radius / 0.005);
		return FMath::Clamp(FMath::DivideAndRoundUp(Facets, 4) * 4, 16, 384);
	}

	void FPropsModel::RoundEdges(UDynamicMesh& Mesh, const double EdgeRadius)
	{
		UGeometryScriptLibrary_MeshPolygroupFunctions::ComputePolygroupsFromAngleThreshold(&Mesh, FGeometryScriptGroupLayer(), HardEdgeDegrees);

		FGeometryScriptMeshBevelOptions Bevel;
		Bevel.BevelDistance = EdgeRadius * Unit;
		Bevel.Subdivisions = EdgeRounds;
		Bevel.RoundWeight = 1.0f;
		Bevel.bInferMaterialID = true;
		UGeometryScriptLibrary_MeshModelingFunctions::ApplyMeshPolygroupBevel(&Mesh, Bevel);
		SplitNormals(Mesh);
	}

	void FPropsModel::Block(const FVector& Centre, const FVector& Size, const double EdgeRadius, const int32 Material, const FQuat& Rotation)
	{
		const FTransform Placement(Rotation, Centre * Unit);
		const double Radius = FMath::Min(EdgeRadius, 0.45 * Size.GetMin());

		if (Radius <= 0.0)
		{
			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Target.Get(), PrimitiveOptions(Material), Placement, Size.X * Unit, Size.Y * Unit, Size.Z * Unit, 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Center);
			return;
		}

		const FString Key = FString::Printf(TEXT("%.5f %.5f %.5f %.5f %d"), Size.X, Size.Y, Size.Z, Radius, Material);
		TStrongObjectPtr<UDynamicMesh>* Rounded = RoundedBlocks.Find(Key);

		if (!Rounded)
		{
			UDynamicMesh* const Piece = NewMesh();
			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Piece, PrimitiveOptions(Material), FTransform::Identity, Size.X * Unit, Size.Y * Unit, Size.Z * Unit, 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Center);
			RoundEdges(*Piece, Radius);
			Rounded = &RoundedBlocks.Add(Key, TStrongObjectPtr<UDynamicMesh>(Piece));
		}

		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target.Get(), Rounded->Get(), Placement);
	}

	void FPropsModel::Rod(const FVector& Start, const FVector& End, const double Radius, const int32 Material, const int32 Sides)
	{
		const FVector Span = End - Start;
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendCylinder(Target.Get(), PrimitiveOptions(Material), AlongAxis(Start, Span), Radius * Unit, Span.Size() * Unit, Sides > 0 ? Sides : Segments(Radius), 0, true, EGeometryScriptPrimitiveOriginMode::Base);
	}

	void FPropsModel::Drum(const FVector& Centre, const FVector& Axis, const double Radius, const double Thickness, const double EdgeRadius, const int32 Material, const int32 Sides)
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
			for (int32 Step = 0; Step <= EdgeRounds + 1; ++Step)
			{
				const double Angle = UE_HALF_PI * Step / (EdgeRounds + 1);
				Profile.Add(FVector2D(Radius - Round + Round * FMath::Sin(Angle), -Half + Round - Round * FMath::Cos(Angle)));
			}

			for (int32 Step = 0; Step <= EdgeRounds + 1; ++Step)
			{
				const double Angle = UE_HALF_PI * Step / (EdgeRounds + 1);
				Profile.Add(FVector2D(Radius - Round + Round * FMath::Cos(Angle), Half - Round + Round * FMath::Sin(Angle)));
			}
		}

		for (FVector2D& Point : Profile)
		{
			Point *= Unit;
		}

		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target.Get(), Revolve(Profile, Material, Sides > 0 ? Sides : Segments(Radius), true), AlongAxis(Centre, Axis));
	}

	void FPropsModel::Ring(const FVector& Centre, const FVector& Axis, const double Radius, const double TubeRadius, const int32 Material)
	{
		const int32 TubeSides = FMath::Clamp(FMath::CeilToInt32(UE_TWO_PI * TubeRadius / 0.002), 8, 24);
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendTorus(
			Target.Get(), PrimitiveOptions(Material), AlongAxis(Centre, Axis), FGeometryScriptRevolveOptions(), Radius * Unit, TubeRadius * Unit, Segments(Radius), TubeSides, EGeometryScriptPrimitiveOriginMode::Center);
	}

	void FPropsModel::Turned(const FVector& Base, const FVector& Axis, const TConstArrayView<FVector2D> Profile, const int32 Material, const int32 Sides)
	{
		TArray<FVector2D> Path;
		double Radius = 0.0;

		for (const FVector2D& Point : Profile)
		{
			Path.Add(Point * Unit);
			Radius = FMath::Max(Radius, Point.X);
		}

		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target.Get(), Revolve(Path, Material, Sides > 0 ? Sides : Segments(Radius), false), AlongAxis(Base, Axis));
	}

	void FPropsModel::Cable(const TConstArrayView<FVector> Points, const double Radius, const int32 Material)
	{
		const TArray<FVector> Curve = SmoothCurve(Points, FMath::Max(4.0 * Radius, 0.01));

		if (Curve.Num() < 2)
		{
			return;
		}

		TArray<FTransform> Frames;
		FVector Normal = FVector::ZeroVector;

		for (int32 Index = 0; Index < Curve.Num(); ++Index)
		{
			const FVector Tangent = (Curve[FMath::Min(Index + 1, Curve.Num() - 1)] - Curve[FMath::Max(Index - 1, 0)]).GetSafeNormal();

			// The section is carried along the curve without twisting: each frame's normal is the last one's, kept square to the new tangent.
			Normal = Index == 0 ? FVector::CrossProduct(Tangent, FMath::Abs(Tangent.Y) < 0.9 ? FVector::YAxisVector : FVector::XAxisVector).GetSafeNormal() : (Normal - Tangent * FVector::DotProduct(Normal, Tangent)).GetSafeNormal();
			Frames.Add(FTransform(FMatrix(Tangent, Normal, FVector::CrossProduct(Tangent, Normal), FVector::ZeroVector).ToQuat(), Curve[Index] * Unit));
		}

		const int32 Sides = FMath::Clamp(FMath::CeilToInt32(UE_TWO_PI * Radius / 0.003), 8, 16);
		TArray<FVector2D> Section;

		for (int32 Side = 0; Side < Sides; ++Side)
		{
			const double Angle = UE_TWO_PI * Side / Sides;
			Section.Add(FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)) * Radius * Unit);
		}

		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendSweepPolygon(Target.Get(), PrimitiveOptions(Material, EGeometryScriptPrimitivePolygroupMode::SingleGroup), FTransform::Identity, Section, Frames, false, true);
	}

	void FPropsModel::Plane(const FVector2D& Size, const FTransform& Placement, const int32 Material, const int32 StepsAcross, const int32 StepsUp)
	{
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendRectangleXY(Target.Get(), PrimitiveOptions(Material, EGeometryScriptPrimitivePolygroupMode::SingleGroup), InUnit(Placement), Size.X * Unit, Size.Y * Unit, StepsAcross, StepsUp);
	}

	void FPropsModel::Append(const FPropsModel& Other, const FTransform& Placement)
	{
		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target.Get(), Other.Target.Get(), InUnit(Placement));
	}

	TArray<FVector> FPropsModel::SmoothCurve(const TConstArrayView<FVector> Points, const double Step)
	{
		return SmoothThrough(Points, Step);
	}

	TArray<FVector2D> FPropsModel::SmoothProfile(const TConstArrayView<FVector2D> Points, const double Step)
	{
		return SmoothThrough(Points, Step);
	}

	TArray<FVector2D> FPropsModel::RoundedRectangle(const FVector2D& Size, const double CornerRadius)
	{
		const FVector2D Half = 0.5 * Size;
		const double Radius = FMath::Min(CornerRadius, 0.5 * Size.GetMin());
		const int32 CornerSteps = FMath::Max(4, Segments(Radius) / 4);
		const FVector2D Corners[] = {FVector2D(Half.X - Radius, Half.Y - Radius), FVector2D(Radius - Half.X, Half.Y - Radius), FVector2D(Radius - Half.X, Radius - Half.Y), FVector2D(Half.X - Radius, Radius - Half.Y)};
		TArray<FVector2D> Outline;

		for (int32 Corner = 0; Corner < 4; ++Corner)
		{
			for (int32 Step = 0; Step <= CornerSteps; ++Step)
			{
				const double Angle = UE_HALF_PI * (Corner + static_cast<double>(Step) / CornerSteps);
				Outline.Add(Corners[Corner] + Radius * FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)));
			}
		}

		return Outline;
	}
}
