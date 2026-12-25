#include "Kernel/PlanModel.h"

#include "Algo/Reverse.h"
#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMesh/MeshTransforms.h"
#include "GeometryScript/MeshBasicEditFunctions.h"
#include "GeometryScript/MeshModelingFunctions.h"
#include "GeometryScript/MeshNormalsFunctions.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "Math/InterpCurve.h"
#include "Math/RotationMatrix.h"
#include "UDynamicMesh.h"

#include "Kernel/SurfaceLayout.h"
#include "Kernel/TransientDynamicMesh.h"
#include "Kernel/TubeSweep.h"
#include "StageSpace.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The model's unit: the plan's metres are modelled as centimetres, the unit Geometry Script's tolerances are
		 * made for.
		 */
		constexpr double Unit = StageSpace::CentimetresPerMetre;

		/**
		 * The angle beyond which a modelled edge is hard: its faces keep normals of their own, and a turned piece keeps
		 * it.
		 */
		constexpr float HardEdgeDegrees = 40.0f;

		/**
		 * The fewest faces a rounded edge turns through: a quarter turn in three keeps each step (30°) below the hard
		 * edge angle, so the round shades smooth.
		 */
		constexpr int32 LeastRoundFaces = 3;

		/**
		 * The deepest a curve's span is halved while it is sampled: a span is never cut into more than 2^12 chords.
		 */
		constexpr int32 MostHalvings = 12;

		/**
		 * The options of a primitive drawn with a material id, a polygroup to each of its faces where not said
		 * otherwise.
		 */
		FGeometryScriptPrimitiveOptions PrimitiveOptions(const int32 Material, const EGeometryScriptPrimitivePolygroupMode Polygroups = EGeometryScriptPrimitivePolygroupMode::PerFace)
		{
			FGeometryScriptPrimitiveOptions Options;
			Options.MaterialID = Material;
			Options.PolygroupMode = Polygroups;

			return Options;
		}

		/**
		 * A placement in the model's unit, its z axis along a direction.
		 */
		FTransform AlongAxis(const FVector& Origin, const FVector& Axis)
		{
			return FTransform(FQuat::FindBetweenNormals(FVector::ZAxisVector, Axis.GetSafeNormal()), Origin * Unit);
		}

		/**
		 * A placement given in metres, carried into the model's unit.
		 */
		FTransform InUnit(const FTransform& Placement)
		{
			return FTransform(Placement.GetRotation(), Placement.GetTranslation() * Unit, Placement.GetScale3D());
		}

		/**
		 * The size in metres of the face a triangle lies on, across (u) and down (v), read from how far the model moves
		 * along each axis of the piece layout, which runs from 0 to 1 over the face: the lengths of the two columns of
		 * the map from the layout to the model's centimetres.
		 */
		FVector2f FaceSize(const UE::Geometry::FDynamicMesh3& Mesh, const UE::Geometry::FDynamicMeshUVOverlay& PieceLayout, const int32 Triangle)
		{
			FVector3d Corners[3];
			Mesh.GetTriVertices(Triangle, Corners[0], Corners[1], Corners[2]);
			FVector2f Uvs[3];
			PieceLayout.GetTriElements(Triangle, Uvs[0], Uvs[1], Uvs[2]);

			const FVector2d Along1(Uvs[1] - Uvs[0]);
			const FVector2d Along2(Uvs[2] - Uvs[0]);
			const double Determinant = Along1.X * Along2.Y - Along1.Y * Along2.X;

			if (FMath::IsNearlyZero(Determinant, 1e-12))
			{
				return FVector2f::One();
			}

			const FVector3d Edge1 = Corners[1] - Corners[0];
			const FVector3d Edge2 = Corners[2] - Corners[0];
			const FVector3d PerU = (Edge1 * Along2.Y - Edge2 * Along1.Y) / Determinant;
			const FVector3d PerV = (Edge2 * Along1.X - Edge1 * Along2.X) / Determinant;

			return FVector2f(static_cast<float>(PerU.Size() / Unit), static_cast<float>(PerV.Size() / Unit));
		}

		/**
		 * Gives every triangle of a mesh a material id: the revolve keeps none of its options'.
		 */
		void SetMaterialId(UE::Geometry::FDynamicMesh3& Mesh, const int32 Material)
		{
			if (!Mesh.Attributes()->HasMaterialID())
			{
				Mesh.Attributes()->EnableMaterialID();
			}

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				Mesh.Attributes()->GetMaterialID()->SetValue(Triangle, Material);
			}
		}

		/**
		 * How far a point lies from the segment between two others.
		 */
		template <typename TVector> double DistanceToSegment(const TVector& Point, const TVector& From, const TVector& To)
		{
			const TVector Span = To - From;
			const double SpanSquared = Span.SizeSquared();
			const double Along = SpanSquared > 0.0 ? FMath::Clamp(TVector::DotProduct(Point - From, Span) / SpanSquared, 0.0, 1.0) : 0.0;

			return (Point - (From + Span * Along)).Size();
		}

		/**
		 * A smooth curve through control points, the engine's automatic (Catmull-Rom) curve: each span halved until
		 * every chord keeps within a tolerance of the curve (checked at its middle and quarters, so an S-bend is not
		 * mistaken for straight) and no longer than a step, every control point kept.
		 */
		template <typename TCurve, typename TPoint, typename TVector> TArray<TVector> SmoothThrough(const TConstArrayView<TVector> Points, const double Tolerance, const double Step)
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

			/**
			 * The curve at a key: a control point's number, or a share of the way on to the next.
			 */
			const auto At = [&Curve](const double Key) {
				return Curve.Eval(static_cast<float>(Key), TVector::ZeroVector);
			};

			/**
			 * Adds the points of the curve between two keys, the first left out, halving the span until a chord will
			 * do.
			 */
			const auto Sample = [&At, &Smooth, Tolerance, Step](const auto& Self, const double From, const double To, const int32 Halvings) -> void {
				const TVector Start = At(From);
				const TVector End = At(To);
				const double Width = To - From;
				const double Stray = FMath::Max3(DistanceToSegment(At(From + 0.25 * Width), Start, End), DistanceToSegment(At(From + 0.5 * Width), Start, End), DistanceToSegment(At(From + 0.75 * Width), Start, End));

				if (Halvings < MostHalvings && (Stray > Tolerance || (End - Start).Size() > Step))
				{
					Self(Self, From, From + 0.5 * Width, Halvings + 1);
					Self(Self, From + 0.5 * Width, To, Halvings + 1);

					return;
				}

				Smooth.Add(End);
			};

			Smooth.Add(Points[0]);

			for (int32 Span = 0; Span + 1 < Points.Num(); ++Span)
			{
				Sample(Sample, Span, Span + 1, 0);
			}

			return Smooth;
		}

		/**
		 * A cylinder's profile (centimetres) of a radius and a length up from 0, cut every step along it, its rims
		 * rounded with a radius in faces.
		 */
		TArray<FVector2D> RoundedCylinder(const double Radius, const double Length, const double EdgeRadius, const int32 RimFaces, const double Step)
		{
			const double Round = FMath::Min(EdgeRadius, 0.45 * FMath::Min(Length, Radius));
			TArray<FVector2D> Profile;

			for (int32 Face = 0; Face <= RimFaces; ++Face)
			{
				const double Angle = UE_HALF_PI * static_cast<float>(Face) / static_cast<float>(RimFaces);
				Profile.Add(FVector2D(Radius - Round + Round * FMath::Sin(Angle), Round - Round * FMath::Cos(Angle)));
			}

			const int32 Cuts = FMath::Max(1, FMath::CeilToInt32((Length - 2.0 * Round) / Step));

			for (int32 Cut = 1; Cut < Cuts; ++Cut)
			{
				Profile.Add(FVector2D(Radius, Round + (Length - 2.0 * Round) * Cut / Cuts));
			}

			for (int32 Face = 0; Face <= RimFaces; ++Face)
			{
				const double Angle = UE_HALF_PI * static_cast<float>(Face) / static_cast<float>(RimFaces);
				Profile.Add(FVector2D(Radius - Round + Round * FMath::Cos(Angle), Length - Round + Round * FMath::Sin(Angle)));
			}

			return Profile;
		}
	}

	FPlanModel FPlanModel::ForStructure()
	{
		return FPlanModel({.Tolerance = 0.0005, .LeastEdgeRadius = 0.003, .SegmentLength = 0.5});
	}

	FPlanModel FPlanModel::ForProp()
	{
		return FPlanModel({.Tolerance = 0.0001, .LeastEdgeRadius = 0.001, .SegmentLength = 0.5});
	}

	FPlanModel::FPlanModel(const FPlanModelDetail& Detail) : Detail(Detail), Target(MakeUnique<FTransientDynamicMesh>()), Piece(MakeUnique<FTransientDynamicMesh>())
	{
		check(Detail.Tolerance > 0.0 && Detail.LeastEdgeRadius > 0.0 && Detail.SegmentLength > 0.0);

		Target->Get()->EditMesh([](UE::Geometry::FDynamicMesh3& Mesh) {
			Mesh.EnableAttributes();
			Mesh.Attributes()->SetNumUVLayers(SurfaceLayout::Layers);
			Mesh.Attributes()->EnableMaterialID();
		});
	}

	FPlanModel::~FPlanModel() = default;
	FPlanModel::FPlanModel(FPlanModel&&) = default;
	FPlanModel& FPlanModel::operator=(FPlanModel&&) = default;

	int32 FPlanModel::FacesFor(const double Radius, const double Angle) const
	{
		// A chord across an arc of a radius strays from it by r (1 - cos(θ / 2)), so the widest arc a face may span is
		// 2 acos(1 - tolerance / r).
		const double Widest = 2.0 * FMath::Acos(FMath::Max(1.0 - Detail.Tolerance / FMath::Max(Radius, Detail.Tolerance), -1.0));

		return FMath::Max(1, FMath::CeilToInt32(Angle / Widest));
	}

	int32 FPlanModel::SidesFor(const double Radius) const
	{
		return FMath::Max(8, FMath::DivideAndRoundUp(FacesFor(Radius, UE_TWO_PI), 4) * 4);
	}

	int32 FPlanModel::RoundFaces(const double Radius) const
	{
		return FMath::Max(FacesFor(Radius, UE_HALF_PI), LeastRoundFaces);
	}

	void FPlanModel::AddPiece(const FTransform& Placement)
	{
		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target->Get(), Piece->Get(), Placement, false, FGeometryScriptAppendMeshOptions(), Target->Debug());
		Piece->Get()->Reset();
	}

	void FPlanModel::Revolve(const TConstArrayView<FVector2D> Profile, const bool bIsCapped, const int32 Sides, const int32 Material, const FTransform& Placement)
	{
		FGeometryScriptRevolveOptions Options;
		Options.bHardNormals = true;
		Options.HardNormalAngle = HardEdgeDegrees;
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendRevolvePath(Piece->Get(), PrimitiveOptions(Material), FTransform::Identity, TArray<FVector2D>(Profile.GetData(), Profile.Num()), Options, Sides, bIsCapped, Target->Debug());
		Piece->Get()->EditMesh([Profile, Material](UE::Geometry::FDynamicMesh3& Mesh) {
			SetMaterialId(Mesh, Material);
			SurfaceLayout::LayOutRevolved(Mesh, Profile);
		});
		AddPiece(Placement);
	}

	void FPlanModel::Sweep(const TConstArrayView<FVector> Line, const double Radius, const int32 Material)
	{
		TArray<FVector3d> Centimetres;
		Centimetres.Reserve(Line.Num());

		for (const FVector& Point : Line)
		{
			Centimetres.Add(Point * Unit);
		}

		Piece->Get()->SetMesh(TubeSweep::Sweep(Centimetres, Radius * Unit, SidesFor(Radius), Material));
		AddPiece(FTransform::Identity);
	}

	void FPlanModel::Block(const FVector& Centre, const FVector& Size, const double EdgeRadius, const int32 Material, const FQuat& Rotation)
	{
		const double Radius = FMath::Min(FMath::Max(EdgeRadius, Detail.LeastEdgeRadius), 0.45 * Size.GetMin());
		const FBlockKey Key{.Size = Size, .Radius = Radius, .Material = Material};
		TUniquePtr<FTransientDynamicMesh>* Made = Blocks.Find(Key);

		if (!Made)
		{
			TUniquePtr<FTransientDynamicMesh> NewBlock = MakeUnique<FTransientDynamicMesh>();
			UDynamicMesh* const Box = NewBlock->Get();
			const FVector Dimensions = Size * Unit;

			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Box, PrimitiveOptions(Material), FTransform::Identity, Dimensions.X, Dimensions.Y, Dimensions.Z, 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Center, Target->Debug());

			// The box's faces are its polygroups, so the bevel rounds every edge; it infers the new faces' material id
			// from their neighbours and falls back to the one it is given where three faces meet.
			FGeometryScriptMeshBevelOptions Bevel;
			Bevel.BevelDistance = Radius * Unit;
			Bevel.Subdivisions = RoundFaces(Radius) - 1;
			Bevel.RoundWeight = 1.0f;
			Bevel.bInferMaterialID = true;
			Bevel.SetMaterialID = Material;
			UGeometryScriptLibrary_MeshModelingFunctions::ApplyMeshPolygroupBevel(Box, Bevel, Target->Debug());

			FGeometryScriptSplitNormalsOptions Split;
			Split.OpeningAngleDeg = HardEdgeDegrees;
			UGeometryScriptLibrary_MeshNormalsFunctions::ComputeSplitNormals(Box, Split, FGeometryScriptCalculateNormalsOptions(), Target->Debug());

			Box->EditMesh([&Dimensions](UE::Geometry::FDynamicMesh3& Mesh) {
				SurfaceLayout::LayOutBox(Mesh, Dimensions);
			});
			Made = &Blocks.Add(Key, MoveTemp(NewBlock));
		}

		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target->Get(), (*Made)->Get(), FTransform(Rotation, Centre * Unit), false, FGeometryScriptAppendMeshOptions(), Target->Debug());
	}

	void FPlanModel::Rod(const FVector& Start, const FVector& End, const double Radius, const int32 Material, const int32 Sides)
	{
		const FVector Span = End - Start;
		const double Round = FMath::Min(Detail.LeastEdgeRadius, 0.45 * Radius);

		Revolve(RoundedCylinder(Radius * Unit, Span.Size() * Unit, Round * Unit, RoundFaces(Round), Detail.SegmentLength * Unit), true, Sides > 0 ? Sides : SidesFor(Radius), Material, AlongAxis(Start, Span));
	}

	void FPlanModel::Drum(const FVector& Centre, const FVector& Axis, const double Radius, const double Thickness, const double EdgeRadius, const int32 Material)
	{
		const double Round = FMath::Max(EdgeRadius, Detail.LeastEdgeRadius);

		Revolve(RoundedCylinder(Radius * Unit, Thickness * Unit, Round * Unit, RoundFaces(Round), Detail.SegmentLength * Unit), true, SidesFor(Radius), Material, AlongAxis(Centre - 0.5 * Thickness * Axis.GetSafeNormal(), Axis));
	}

	void FPlanModel::Ring(const FVector& Centre, const FVector& Axis, const double Radius, const double TubeRadius, const int32 Material)
	{
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendTorus(
			Piece->Get(), PrimitiveOptions(Material), FTransform::Identity, FGeometryScriptRevolveOptions(), Radius * Unit, TubeRadius * Unit, SidesFor(Radius + TubeRadius), SidesFor(TubeRadius), EGeometryScriptPrimitiveOriginMode::Center, Target->Debug());
		Piece->Get()->EditMesh([Radius, TubeRadius](UE::Geometry::FDynamicMesh3& Mesh) {
			SurfaceLayout::LayOutTorus(Mesh, Radius * Unit, TubeRadius * Unit);
		});
		AddPiece(AlongAxis(Centre, Axis));
	}

	void FPlanModel::Turned(const FVector& Base, const FVector& Axis, const TConstArrayView<FVector2D> Profile, const int32 Material)
	{
		TArray<FVector2D> Path;
		Path.Reserve(Profile.Num());
		double Radius = 0.0;

		for (const FVector2D& Point : Profile)
		{
			Path.Add(Point * Unit);
			Radius = FMath::Max(Radius, Point.X);
		}

		Revolve(Path, false, SidesFor(Radius), Material, AlongAxis(Base, Axis));
	}

	void FPlanModel::Cable(const TConstArrayView<FVector> Points, const double Radius, const int32 Material)
	{
		Sweep(Smooth(Points), Radius, Material);
	}

	void FPlanModel::BentTube(const TConstArrayView<FVector> Corners, const double BendRadius, const double Radius, const int32 Material)
	{
		TArray<FVector> Line = {Corners[0]};

		/**
		 * Runs straight on to a point, in steps no longer than the detail's segment.
		 */
		const auto RunTo = [this, &Line](const FVector& Point) {
			const FVector From = Line.Last();
			const int32 Steps = FMath::Max(1, FMath::CeilToInt32(FVector::Distance(From, Point) / Detail.SegmentLength));

			for (int32 Step = 1; Step <= Steps; ++Step)
			{
				Line.Add(FMath::Lerp(From, Point, static_cast<double>(Step) / Steps));
			}
		};

		for (int32 Corner = 1; Corner + 1 < Corners.Num(); ++Corner)
		{
			const FVector In = (Corners[Corner] - Corners[Corner - 1]).GetSafeNormal();
			const FVector Out = (Corners[Corner + 1] - Corners[Corner]).GetSafeNormal();
			const double Angle = FMath::Acos(FMath::Clamp(In | Out, -1.0, 1.0));

			if (Angle < UE_KINDA_SMALL_NUMBER)
			{
				continue;
			}

			// The arc leaves the run before the corner and meets the run after it as far from the corner.
			const FVector ToPivot = (Out - (Out | In) * In).GetSafeNormal();
			const FVector Start = Corners[Corner] - BendRadius * FMath::Tan(0.5 * Angle) * In;
			checkf(((Start - Line.Last()) | In) > 0.0, TEXT("The run to corner %d is too short for the bends at its ends"), Corner);
			RunTo(Start);
			const FVector Pivot = Start + BendRadius * ToPivot;
			const int32 Faces = FacesFor(BendRadius + Radius, Angle);

			for (int32 Face = 1; Face <= Faces; ++Face)
			{
				const double Turned = Angle * Face / Faces;
				Line.Add(Pivot + BendRadius * (FMath::Sin(Turned) * In - FMath::Cos(Turned) * ToPivot));
			}
		}

		checkf(((Corners.Last() - Line.Last()) | (Corners.Last() - Corners.Last(1))) > 0.0, TEXT("The last run is too short for the bend before it"));
		RunTo(Corners.Last());
		Sweep(Line, Radius, Material);
	}

	void FPlanModel::Profile(const TConstArrayView<FVector2D> Outline, const FVector& Start, const FVector& End, const FVector& Up, const int32 Material)
	{
		const FVector Along = (End - Start).GetSafeNormal();
		const double Length = (End - Start).Size() * Unit;
		TArray<FVector2D> Section;
		Section.Reserve(Outline.Num());
		double Turning = 0.0;

		for (int32 Point = 0; Point < Outline.Num(); ++Point)
		{
			Section.Add(Outline[Point] * Unit);
			Turning += FVector2D::CrossProduct(Outline[Point], Outline[(Point + 1) % Outline.Num()]);
		}

		// The extrusion faces outward round an outline wound against the clock.
		if (Turning < 0.0)
		{
			Algo::Reverse(Section);
		}

		// A run along one of the plan's axes needs no cuts: its facets' bounds are as thin as they are.
		const bool bIsOnAxis = Along.GetAbsMax() > 1.0 - UE_DOUBLE_KINDA_SMALL_NUMBER;
		const int32 Pieces = Length > LongestWhole * Unit ? FMath::CeilToInt32(Length / (LongestPiece * Unit)) : 1;
		const double Step = Length / Pieces;
		const FQuat Turn = FRotationMatrix::MakeFromZY(Along, Up).ToQuat();

		for (int32 Each = 0; Each < Pieces; ++Each)
		{
			// Pieces run a centimetre into each other, so no light passes between them; the ends stay where they are.
			const double From = Each == 0 ? 0.0 : Each * Step - PieceOverlap * Unit;
			const double To = Each + 1 == Pieces ? Length : (Each + 1) * Step + PieceOverlap * Unit;
			const int32 Cuts = bIsOnAxis ? 1 : FMath::Max(1, FMath::CeilToInt32((To - From) / (Detail.SegmentLength * Unit)));

			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendSimpleExtrudePolygon(
				Piece->Get(), PrimitiveOptions(Material), FTransform::Identity, Section, static_cast<float>(To - From), Cuts + 1, true, EGeometryScriptPrimitiveOriginMode::Base, Target->Debug());

			FGeometryScriptSplitNormalsOptions Split;
			Split.OpeningAngleDeg = HardEdgeDegrees;
			UGeometryScriptLibrary_MeshNormalsFunctions::ComputeSplitNormals(Piece->Get(), Split, FGeometryScriptCalculateNormalsOptions(), Target->Debug());
			Piece->Get()->EditMesh([&Section, From, Length](UE::Geometry::FDynamicMesh3& Mesh) {
				SurfaceLayout::LayOutExtruded(Mesh, Section, From, Length);
			});
			AddPiece(FTransform(Turn, Start * Unit + From * Along));
		}
	}

	void FPlanModel::Plane(const FVector2D& Size, const FTransform& Placement, const int32 Material, const int32 StepsAcross, const int32 StepsUp)
	{
		UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendRectangleXY(Piece->Get(), PrimitiveOptions(Material, EGeometryScriptPrimitivePolygroupMode::SingleGroup), FTransform::Identity, Size.X * Unit, Size.Y * Unit, StepsAcross, StepsUp, Target->Debug());
		Piece->Get()->EditMesh([&Size](UE::Geometry::FDynamicMesh3& Mesh) {
			SurfaceLayout::LayOutBox(Mesh, FVector3d(Size.X, Size.Y, 0.0) * Unit);
		});
		AddPiece(InUnit(Placement));
	}

	void FPlanModel::Append(const FPlanModel& Other, const FTransform& Placement)
	{
		UGeometryScriptLibrary_MeshBasicEditFunctions::AppendMesh(Target->Get(), Other.Target->Get(), InUnit(Placement), false, FGeometryScriptAppendMeshOptions(), Target->Debug());
	}

	void FPlanModel::Reshape(const TFunctionRef<void(UE::Geometry::FDynamicMesh3&)>& Change)
	{
		Target->Get()->EditMesh([&Change](UE::Geometry::FDynamicMesh3& Mesh) {
			Change(Mesh);
		});
	}

	const UE::Geometry::FDynamicMesh3& FPlanModel::Mesh() const
	{
		return Target->Get()->GetMeshRef();
	}

	UE::Geometry::FDynamicMesh3 FPlanModel::InWorld(const TConstArrayView<FMeshSlot> SlotsByMaterialId) &&
	{
		UE::Geometry::FDynamicMesh3 World = MoveTemp(*Target->Get()->ExtractMesh());
		const UE::Geometry::FDynamicMeshMaterialAttribute* const MaterialIds = World.Attributes()->GetMaterialID();
		UE::Geometry::FDynamicMeshUVOverlay* const Metres = World.Attributes()->GetUVLayer(SurfaceLayout::MetresLayer);
		const UE::Geometry::FDynamicMeshUVOverlay* const PieceLayout = World.Attributes()->GetUVLayer(SurfaceLayout::PieceLayer);
		TMap<int32, int32> Laid;

		// A material laid out on faces reads the piece layout in the first layer, where every material reads; one laid
		// out in metres on its faces reads it scaled by the face's size.
		for (const int32 Triangle : World.TriangleIndicesItr())
		{
			const int32 MaterialId = MaterialIds->GetValue(Triangle);

			if (!SlotsByMaterialId.IsValidIndex(MaterialId) || SlotsByMaterialId[MaterialId].Layout == ETextureLayout::Metres)
			{
				continue;
			}

			const UE::Geometry::FIndex3i Elements = PieceLayout->GetTriangle(Triangle);
			const FVector2f Scale = SlotsByMaterialId[MaterialId].Layout == ETextureLayout::FaceMetres ? FaceSize(World, *PieceLayout, Triangle) : FVector2f::One();
			UE::Geometry::FIndex3i Copied;

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				const int32* const Known = Laid.Find(Elements[Corner]);
				Copied[Corner] = Known ? *Known : Laid.Add(Elements[Corner], Metres->AppendElement(PieceLayout->GetElement(Elements[Corner]) * Scale));
			}

			Metres->SetTriangle(Triangle, Copied);
		}

		MeshTransforms::ApplyTransform(World, [](const FVector3d& Position) {
			return StageSpace::Direction(Position);
		}, [](const FVector3f& Normal) {
			return FVector3f(StageSpace::Direction(FVector(Normal)));
		});

		// The carry into Unreal's axes mirrors the space, which turns every triangle inside out; the normals were
		// carried already.
		World.ReverseOrientation(false);

		return World;
	}

	TOptional<FString> FPlanModel::Error() const
	{
		return Target->Error();
	}

	TArray<FVector> FPlanModel::Smooth(const TConstArrayView<FVector> Points) const
	{
		return SmoothThrough<FInterpCurveVector, FInterpCurvePointVector>(Points, Detail.Tolerance, Detail.SegmentLength);
	}

	TArray<FVector2D> FPlanModel::SmoothProfile(const TConstArrayView<FVector2D> Points) const
	{
		return SmoothThrough<FInterpCurveVector2D, FInterpCurvePointVector2D>(Points, Detail.Tolerance, Detail.SegmentLength);
	}

	FQuat FPlanModel::Turn(const FVector& Axis, const double Degrees)
	{
		return FQuat(Axis, FMath::DegreesToRadians(Degrees));
	}
}
