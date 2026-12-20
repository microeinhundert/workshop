#pragma once

#include "CoreMinimal.h"
#include "Templates/UniquePtr.h"

#include "Finish.h"
#include "Kernel/MeshAssetWriter.h"

namespace UE::Geometry
{
	class FDynamicMesh3;
}

namespace Perihelion
{
	class FTransientDynamicMesh;

	/** How finely a model is tessellated and rounded. */
	struct FPlanModelDetail
	{
		/** The longest facet around a round piece, metres. */
		double FacetLength = 0.005;

		/** The fewest sides of a round piece. */
		int32 MinSides = 16;

		/** The most sides of a round piece. */
		int32 MaxSides = 384;

		/** The faces a rounded edge is bevelled into beyond its first. */
		int32 EdgeRounds = 3;

		/**
		 * The longest facet along a rod, metres. Ray tracing bounds each triangle in a box along the mesh's axes, and a facet running the whole length of a diagonal rod has a box as large as the
		 * rod's own, which every ray crossing it must test: a roof brace's uncut diagonals cost Lumen 6 ms a frame on the M2 Max.
		 */
		double SegmentLength = 0.5;
	};

	/**
	 * A mesh being modelled with Geometry Script in the stage plan's frame: every measurement in metres along the plan's axes (x across the stage, y up, z toward the audience), every rotation about
	 * them. Each call adds one piece by its design dimensions, with the material id it is drawn with, which indexes the slots the mesh is written with (`FinishMaterialId` for the finishes). A
	 * piece's texture coordinates run from 0 to 1 over each of its faces (a block's) or over the whole piece (a round piece's, a plane's: along its width and across its height).
	 *
	 * The model hides three habits of the engine's tools: it models in centimetres (the revolve welds the profile's points within 0.1 units of its axis, a tolerance made for centimetres), it gives a
	 * revolved piece its material id afterwards (the revolve keeps none of its options'), and it names the material id of a bevel's new faces (the bevel leaves a corner where three faces meet at id 0).
	 */
	class FPlanModel
	{
	public:
		/** A model for the venue's structure, seen from metres away: 12 mm facets, 12 to 48 sides, edges rounded in three faces. */
		static FPlanModel ForStructure();

		/** A model for a prop, seen up close: 5 mm facets, 16 to 384 sides, edges rounded in four faces. */
		static FPlanModel ForProp();

		explicit FPlanModel(const FPlanModelDetail& Detail);
		~FPlanModel();

		/** A model owns its mesh: a copy would share it. */
		FPlanModel(const FPlanModel&) = delete;
		FPlanModel& operator=(const FPlanModel&) = delete;
		FPlanModel(FPlanModel&&);
		FPlanModel& operator=(FPlanModel&&);

		/** A box of a size centred on a point and turned about it, its edges rounded with a radius (none at 0); each face's texture coordinates run 0 to 1, u across and v down. */
		void Block(const FVector& Centre, const FVector& Size, double EdgeRadius, int32 Material, const FQuat& Rotation = FQuat::Identity);

		/** A round bar of a radius from one point to another, its ends capped, with the sides its radius needs (`Sides` overrides them). */
		void Rod(const FVector& Start, const FVector& End, double Radius, int32 Material, int32 Sides = 0);

		/** A disc or short cylinder of a radius and a thickness centred on a point, its axis along a direction, its rims rounded with a radius. */
		void Drum(const FVector& Centre, const FVector& Axis, double Radius, double Thickness, double EdgeRadius, int32 Material, int32 Sides = 0);

		/** A ring of a tube radius around an axis through a point. */
		void Ring(const FVector& Centre, const FVector& Axis, double Radius, double TubeRadius, int32 Material);

		/** A turned piece: an open profile of (radius, height) points revolved about an axis through a point, its hard edges kept where the profile turns sharply. `SmoothProfile` rounds a designer's points into one. */
		void Turned(const FVector& Base, const FVector& Axis, TConstArrayView<FVector2D> Profile, int32 Material, int32 Sides = 0);

		/** A cable, hose or rope of a radius along a smooth curve through points. */
		void Cable(TConstArrayView<FVector> Points, double Radius, int32 Material);

		/** A one-sided rectangle of a size in the placement's xy plane, facing its +z, with a grid of steps across it; its texture coordinates run 0 to 1, u along x and v down y. */
		void Plane(const FVector2D& Size, const FTransform& Placement, int32 Material, int32 StepsAcross = 0, int32 StepsUp = 0);

		/** Every piece of another model, placed. */
		void Append(const FPlanModel& Other, const FTransform& Placement = FTransform::Identity);

		/** Changes the mesh as it stands (centimetres along the plan's axes) where no piece shapes it: a drape's folds, a face's material by where it faces. */
		void Reshape(TFunctionRef<void(UE::Geometry::FDynamicMesh3&)> Change);

		/** The model as it stands, in centimetres along the stage plan's axes. */
		const UE::Geometry::FDynamicMesh3& Mesh() const;

		/**
		 * The model carried into Unreal's world (centimetres, Unreal's axes, `StageSpace`), each triangle wound with the flip of handedness, the faces drawn with one of `StageAssets::SurfaceMaterials`
		 * mapped in metres instead (a box projection), as those materials read their texture coordinates.
		 */
		UE::Geometry::FDynamicMesh3 InWorld(TConstArrayView<FMeshSlot> SlotsByMaterialId) const;

		/** The errors Geometry Script reported while modelling, one per line; empty while none has. */
		TOptional<FString> Error() const;

		/** A smooth profile through (radius, height) control points, sampled about a step apart, the first and last points kept. */
		static TArray<FVector2D> SmoothProfile(TConstArrayView<FVector2D> Points, double Step);

		/** A rotation of degrees about one of the plan's axes. */
		static FQuat Turn(const FVector& Axis, double Degrees);

	private:
		/** The sides of a round piece of a radius, metres: a facet no longer than the detail's, a multiple of four between its fewest and most. */
		int32 SidesFor(double Radius) const;

		/** Adds a piece modelled in `Piece`, its texture coordinates fitted to run from 0 to 1, placed (centimetres). */
		void AddPiece(const FTransform& Placement);

		FPlanModelDetail Detail;

		/** The mesh, with the debug sink every call reports to. */
		TUniquePtr<FTransientDynamicMesh> Target;

		/** The mesh a round piece or a plane is modelled in before it joins the model. */
		TUniquePtr<FTransientDynamicMesh> Piece;

		/** The blocks made so far, by size, radius and material, which a repeated block reuses. */
		TMap<FString, TUniquePtr<FTransientDynamicMesh>> Blocks;
	};
}
