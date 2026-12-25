#pragma once

#include "CoreMinimal.h"
#include "Templates/UniquePtr.h"

#include "Finish.h"
#include "Kernel/MeshSlot.h"
#include "Kernel/PlanModelDetail.h"

namespace UE::Geometry
{
	class FDynamicMesh3;
}

namespace Perihelion
{
	class FTransientDynamicMesh;

	/**
	 * A mesh being modelled with Geometry Script in the stage plan's frame: every measurement in metres along the
	 * plan's axes (x across the stage, y up, z toward the audience), every rotation about them. Each call adds one
	 * piece by its design dimensions, with the material id it is drawn with, which indexes the slots the mesh is
	 * written with (`FinishMaterialId` for the finishes). Every piece is laid out in both of `SurfaceLayout`'s texture
	 * coordinate layers: in metres along its surface, and from 0 to 1 over each face (a block's, a plane's) or over the
	 * whole piece.
	 *
	 * How finely a piece follows its shape comes from the model's detail (`FPlanModelDetail`): a round piece gets the
	 * sides, a curve the samples and a rounded edge the faces that keep within its tolerance, so a piece costs the
	 * triangles a camera can tell apart and no more.
	 *
	 * The model hides three habits of the engine's tools: it models in centimetres (the revolve welds the profile's
	 * points within 0.1 units of its axis, a tolerance made for centimetres), it gives a revolved piece its material id
	 * afterwards (the revolve keeps none of its options'), and it names the material id of a bevel's new faces (the
	 * bevel leaves a corner where three faces meet at id 0).
	 */
	class FPlanModel
	{
	public:
		/**
		 * A model for the venue's structure (trusses, steel, the hall), which the closest View sees from about 4.7 m
		 * (the Stage View, 53°, at full zoom a pixel is 0.46 mm): within 0.5 mm, every edge rounded at least 3 mm.
		 */
		static FPlanModel ForStructure();

		/**
		 * A model for a prop (a fixture, the booth, the apron's kit), which the front row sees from about 1.5 m (68° at
		 * a zoom of 7, a pixel is 0.2 mm): within 0.1 mm, every edge rounded at least 1 mm, as a machined or moulded
		 * edge is.
		 */
		static FPlanModel ForProp();

		/**
		 * An empty model that follows its shapes as finely as a detail says, each measure of which is over 0.
		 */
		explicit FPlanModel(const FPlanModelDetail& Detail);

		/**
		 * Lets go of the mesh and of the pieces kept to be reused.
		 */
		~FPlanModel();

		/**
		 * A model owns its mesh: a copy would share it.
		 */
		FPlanModel(const FPlanModel&) = delete;

		/**
		 * Not assigned from a copy, for the same reason.
		 */
		FPlanModel& operator=(const FPlanModel&) = delete;

		/**
		 * Takes another model's mesh; that model is not used again.
		 */
		FPlanModel(FPlanModel&&);

		/**
		 * Takes another model's mesh in place of its own; that model is not used again.
		 */
		FPlanModel& operator=(FPlanModel&&);

		/**
		 * A box of a size centred on a point and turned about it, its edges rounded with a radius, at least the
		 * detail's; its piece layout runs 0 to 1 over each face, u across and v down.
		 */
		void Block(const FVector& Centre, const FVector& Size, double EdgeRadius, int32 Material, const FQuat& Rotation = FQuat::Identity);

		/**
		 * A round bar or tube of a radius from one point to another, its ends capped flat with their rims rounded as
		 * the detail's least edge, with the sides its radius needs; `Sides` overrides them only for a piece scaled
		 * after modelling (a light's beam), whose on-screen size its scale decides.
		 */
		void Rod(const FVector& Start, const FVector& End, double Radius, int32 Material, int32 Sides = 0);

		/**
		 * A disc or short cylinder of a radius and a thickness centred on a point, its axis along a direction, its rims
		 * rounded with a radius, at least the detail's.
		 */
		void Drum(const FVector& Centre, const FVector& Axis, double Radius, double Thickness, double EdgeRadius, int32 Material);

		/**
		 * A ring of a tube radius around an axis through a point.
		 */
		void Ring(const FVector& Centre, const FVector& Axis, double Radius, double TubeRadius, int32 Material);

		/**
		 * A turned piece: an open profile of (radius, height) points revolved about an axis through a point, its hard
		 * edges kept where the profile turns sharply. `SmoothProfile` rounds a designer's points into one.
		 */
		void Turned(const FVector& Base, const FVector& Axis, TConstArrayView<FVector2D> Profile, int32 Material);

		/**
		 * A cable, hose or rope of a radius along a smooth curve through points (`Smooth`), its ends capped flat.
		 */
		void Cable(TConstArrayView<FVector> Points, double Radius, int32 Material);

		/**
		 * One tube of a radius as a tube bender bends it: straight between corners, turned at each of them on an arc of
		 * a bend radius (to the tube's axis) that begins and ends on the runs either side, its ends capped flat. The
		 * runs are long enough for the arcs at their ends.
		 */
		void BentTube(TConstArrayView<FVector> Corners, double BendRadius, double Radius, int32 Material);

		/**
		 * How long a straight piece may be before it is built of several, metres. The graphics card measures the way to
		 * a triangle wrong the longer and thinner it is, by 20 cm at 80 m, and the copy of a mesh it traces joins every
		 * flat face into the longest triangles it can; a bay of a stand, 8 m long, stays whole.
		 */
		static constexpr double LongestWhole = 8.5;

		/**
		 * How long the pieces of a longer one are at most, metres.
		 */
		static constexpr double LongestPiece = 4.0;

		/**
		 * How far such pieces run into each other, metres.
		 */
		static constexpr double PieceOverlap = 0.01;

		/**
		 * A section drawn as a closed outline and run from one point to another, as rolled steel, a folded sheet or a
		 * flight of terraces is, its ends capped and its hard edges kept. The outline's points are metres to the left
		 * of the way from the start to the end and up along `Up`, wound either way. A run over `LongestWhole` is built
		 * of pieces.
		 */
		void Profile(TConstArrayView<FVector2D> Outline, const FVector& Start, const FVector& End, const FVector& Up, int32 Material);

		/**
		 * A one-sided rectangle of a size in the placement's xy plane, facing its +z, with a grid of steps across it;
		 * its piece layout runs 0 to 1, u along x and v down y.
		 */
		void Plane(const FVector2D& Size, const FTransform& Placement, int32 Material, int32 StepsAcross = 0, int32 StepsUp = 0);

		/**
		 * Every piece of another model, placed.
		 */
		void Append(const FPlanModel& Other, const FTransform& Placement = FTransform::Identity);

		/**
		 * Changes the mesh as it stands (centimetres along the plan's axes) where no piece shapes it: a drape's folds,
		 * a face's material by where it faces.
		 */
		void Reshape(const TFunctionRef<void(UE::Geometry::FDynamicMesh3&)>& Change);

		/**
		 * The model as it stands, in centimetres along the stage plan's axes.
		 */
		const UE::Geometry::FDynamicMesh3& Mesh() const;

		/**
		 * The model carried into Unreal's world (centimetres, Unreal's axes, `StageSpace`), each triangle wound with
		 * the flip of handedness, which keeps every layout the right way round; the triangles drawn with a slot laid
		 * out on faces (`ETextureLayout::Face`) read the piece layout in the first layer. It takes the model's mesh
		 * rather than copy it.
		 */
		UE::Geometry::FDynamicMesh3 InWorld(TConstArrayView<FMeshSlot> SlotsByMaterialId) &&;

		/**
		 * The errors Geometry Script reported while modelling, one per line; empty while none has.
		 */
		TOptional<FString> Error() const;

		/**
		 * A smooth curve through control points (the engine's automatic Catmull-Rom curve), sampled so no chord strays
		 * from it by more than the detail's tolerance, every control point kept.
		 */
		TArray<FVector> Smooth(TConstArrayView<FVector> Points) const;

		/**
		 * A smooth profile through (radius, height) control points, sampled as `Smooth` samples a curve.
		 */
		TArray<FVector2D> SmoothProfile(TConstArrayView<FVector2D> Points) const;

		/**
		 * A rotation of degrees about one of the plan's axes.
		 */
		static FQuat Turn(const FVector& Axis, double Degrees);

	private:
		/**
		 * The sides of a round piece of a radius, metres: the fewest, a multiple of four and at least eight, whose
		 * facets keep within the detail's tolerance.
		 */
		int32 SidesFor(double Radius) const;

		/**
		 * The faces an arc of a radius (metres) and an angle needs to keep within the detail's tolerance, at least one.
		 */
		int32 FacesFor(double Radius, double Angle) const;

		/**
		 * The faces an edge rounded with a radius (metres) turns through: as many as keep within the tolerance, and
		 * never so few that the round shades faceted.
		 */
		int32 RoundFaces(double Radius) const;

		/**
		 * A profile turned about the z axis (centimetres) into `Piece` with a number of sides, laid out, given its
		 * material id and placed into the model.
		 */
		void Revolve(TConstArrayView<FVector2D> Profile, bool bIsCapped, int32 Sides, int32 Material, const FTransform& Placement);

		/**
		 * Adds a round tube of a radius along a line of points (metres), its ends capped flat.
		 */
		void Sweep(TConstArrayView<FVector> Line, double Radius, int32 Material);

		/**
		 * Adds the piece modelled in `Piece`, placed (centimetres).
		 */
		void AddPiece(const FTransform& Placement);

		/**
		 * What makes one block another's twin wherever it stands.
		 */
		struct FBlockKey
		{
			/**
			 * Its size, metres.
			 */
			FVector Size;

			/**
			 * The radius its edges are rounded with, metres.
			 */
			double Radius = 0.0;

			/**
			 * Its material id.
			 */
			int32 Material = 0;

			/**
			 * Whether two keys name the same block, to the last digit.
			 */
			bool operator==(const FBlockKey&) const = default;

			friend uint32 GetTypeHash(const FBlockKey& Key)
			{
				return HashCombineFast(HashCombineFast(GetTypeHash(Key.Size), GetTypeHash(Key.Radius)), GetTypeHash(Key.Material));
			}
		};

		/**
		 * How finely the pieces follow their shapes.
		 */
		FPlanModelDetail Detail;

		/**
		 * The mesh, with the debug sink every call reports to.
		 */
		TUniquePtr<FTransientDynamicMesh> Target;

		/**
		 * The mesh a round piece or a plane is modelled in before it joins the model.
		 */
		TUniquePtr<FTransientDynamicMesh> Piece;

		/**
		 * The blocks made so far, which a repeated block reuses.
		 */
		TMap<FBlockKey, TUniquePtr<FTransientDynamicMesh>> Blocks;
	};
}
