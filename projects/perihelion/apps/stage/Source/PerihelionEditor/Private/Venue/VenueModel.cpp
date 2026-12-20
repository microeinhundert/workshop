#include "Venue/VenueModel.h"

#include "GeometryScript/MeshBasicEditFunctions.h"
#include "GeometryScript/MeshModelingFunctions.h"
#include "GeometryScript/MeshNormalsFunctions.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "Math/InterpCurve.h"
#include "UDynamicMesh.h"

namespace Perihelion
{
	namespace
	{
		/** The model's unit: the plan's metres are modelled as Unreal's centimetres, so the engine's tolerances meet the sizes they expect. */
		constexpr double Centimetres = 100.0;

		/** A tube's sides: about one per 12 mm of its circumference, a multiple of four, from 12 to 48. */
		int32 TubeSides(const double Radius)
		{
			const int32 Sides = FMath::DivideAndRoundUp(FMath::CeilToInt32(UE_DOUBLE_TWO_PI * Radius / 0.012), 4) * 4;

			return FMath::Clamp(Sides, 12, 48);
		}

		/** The samples of a swept curve per metre of its length. */
		constexpr double SweepSamplesPerMetre = 8.0;

		/** The options every shape is appended with: drawn with a material id, one polygon group per face. */
		FGeometryScriptPrimitiveOptions ShapeOptions(const int32 MaterialId)
		{
			FGeometryScriptPrimitiveOptions Options;
			Options.MaterialID = MaterialId;
			Options.PolygroupMode = EGeometryScriptPrimitivePolygroupMode::PerFace;

			return Options;
		}

		/** A transform of the plan, metres, as the model's, centimetres. */
		FTransform Modelled(const FQuat& Rotation, const FVector& Metres)
		{
			return FTransform(Rotation, Metres * Centimetres);
		}
	}

	FVenueModel::FVenueModel(TArray<FMeshSlot> Slots) : MaterialSlots(MoveTemp(Slots)), Target(NewObject<UDynamicMesh>()), Scratch(NewObject<UDynamicMesh>())
	{
		Target->EditMesh([](UE::Geometry::FDynamicMesh3& Mesh) {
			Mesh.EnableAttributes();
			Mesh.Attributes()->EnableMaterialID();
		});
	}

	FVenueModel FVenueModel::WithFinishes()
	{
		return FVenueModel(MeshAssetWriter::FinishSlots());
	}

	void FVenueModel::Box(const int32 Slot, const FVector& Centre, const FVector& Size, const FQuat& Rotation)
	{
		const FVector Dimensions = Size * Centimetres;

		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Target.Get(), ShapeOptions(MaterialId(Slot)), Modelled(Rotation, Centre), Dimensions.X, Dimensions.Y, Dimensions.Z, 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Center);
	}

	void FVenueModel::RoundedBox(const int32 Slot, const FVector& Centre, const FVector& Size, const double Radius, const FQuat& Rotation)
	{
		const double Rounding = FMath::Min(Radius, 0.45 * Size.GetMin());

		if (Rounding <= 0.0)
		{
			Box(Slot, Centre, Size, Rotation);

			return;
		}

		const FVector Dimensions = Size * Centimetres;
		FGeometryScriptMeshBevelOptions Bevel;
		Bevel.BevelDistance = Rounding * Centimetres;
		Bevel.bInferMaterialID = true;
		Bevel.SetMaterialID = MaterialId(Slot);
		Bevel.Subdivisions = 2;
		Bevel.RoundWeight = 1.0f;

		FGeometryScriptSplitNormalsOptions Split;
		Split.OpeningAngleDeg = 50.0f;

		Scratch->Reset();
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Scratch.Get(), ShapeOptions(MaterialId(Slot)), Modelled(Rotation, Centre), Dimensions.X, Dimensions.Y, Dimensions.Z, 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Center);
		UGeometryScriptLibrary_MeshModelingFunctions::ApplyMeshPolygroupBevel(Scratch.Get(), Bevel);
		UGeometryScriptLibrary_MeshNormalsFunctions::ComputeSplitNormals(Scratch.Get(), Split, FGeometryScriptCalculateNormalsOptions());
		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target.Get(), Scratch.Get(), FTransform::Identity, true);
	}

	void FVenueModel::Tube(const int32 Slot, const FVector& From, const FVector& To, const double Radius)
	{
		const FVector Span = To - From;
		const FQuat Aim = FQuat::FindBetweenNormals(FVector::ZAxisVector, Span.GetSafeNormal());

		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendCylinder(Target.Get(), ShapeOptions(MaterialId(Slot)), Modelled(Aim, From), Radius * Centimetres, Span.Size() * Centimetres, TubeSides(Radius), 0, true, EGeometryScriptPrimitiveOriginMode::Base);
	}

	void FVenueModel::Sweep(const int32 Slot, const TConstArrayView<FVector> Points, const double Radius)
	{
		check(Points.Num() >= 2);

		FInterpCurveVector Curve;
		double Length = 0.0;

		for (int32 Index = 0; Index < Points.Num(); ++Index)
		{
			Length += Index > 0 ? FVector::Dist(Points[Index - 1], Points[Index]) : 0.0;
			Curve.Points.Add(FInterpCurvePointVector(Index, Points[Index], FVector::ZeroVector, FVector::ZeroVector, CIM_CurveAuto));
		}

		Curve.AutoSetTangents();

		const int32 Samples = FMath::Max(2, FMath::CeilToInt32(Length * SweepSamplesPerMetre));
		const int32 Sides = TubeSides(Radius);
		TArray<FTransform> Path;
		TArray<FVector2D> Section;

		for (int32 Sample = 0; Sample <= Samples; ++Sample)
		{
			Path.Add(FTransform(Curve.Eval(static_cast<float>(Points.Num() - 1) * Sample / Samples) * Centimetres));
		}

		for (int32 Side = 0; Side < Sides; ++Side)
		{
			const double Angle = UE_DOUBLE_TWO_PI * Side / Sides;

			Section.Add(FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)) * Radius * Centimetres);
		}

		// A miter limit above 1 aligns each frame of the path with the curve's direction.
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendSweepPolygon(Target.Get(), ShapeOptions(MaterialId(Slot)), FTransform::Identity, Section, Path, false, true, 1.0f, 1.0f, 0.0f, 1.5f);
	}

	void FVenueModel::Panel(const int32 Slot, const FVector& Centre, const double Width, const double Height, const FQuat& Rotation)
	{
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendRectangleXY(Target.Get(), ShapeOptions(MaterialId(Slot)), Modelled(Rotation, Centre), Width * Centimetres, Height * Centimetres);
	}

	void FVenueModel::Append(const FVenueModel& Other, const FTransform& Transform)
	{
		check(Other.MaterialSlots.Num() == MaterialSlots.Num());

		const FTransform Moved(Transform.GetRotation(), Transform.GetTranslation() * Centimetres, Transform.GetScale3D());

		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target.Get(), Other.Target.Get(), Moved, true);
	}

	const UE::Geometry::FDynamicMesh3& FVenueModel::Mesh() const
	{
		return Target->GetMeshRef();
	}

	TConstArrayView<FMeshSlot> FVenueModel::Slots() const
	{
		return MaterialSlots;
	}

	FQuat FVenueModel::Turn(const FVector& Axis, const double Degrees)
	{
		return FQuat(Axis, FMath::DegreesToRadians(Degrees));
	}

	int32 FVenueModel::MaterialId(const int32 Slot) const
	{
		checkf(MaterialSlots.IsValidIndex(Slot), TEXT("The model has no material slot %d."), Slot);

		return Slot;
	}
}
