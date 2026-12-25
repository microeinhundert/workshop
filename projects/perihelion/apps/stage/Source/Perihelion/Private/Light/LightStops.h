#pragma once

#include "Chaos/TriangleMeshImplicitObject.h"
#include "CoreMinimal.h"

#include "LightReach.h"

#if WITH_EDITOR

class AActor;

/**
 * Where light stops by the triangles of the stage's collision, asked on the processor: a second opinion on the reaches
 * the graphics card traces (`UPerihelionLightReach`), for a spec, which has no graphics card, and for the check that
 * sets the two side by side (`Perihelion.LightReach.Compare`). The stage itself never asks it: the rays of one frame
 * take it 24 ms.
 *
 * A mesh's collision is the engine's simplified copy of it, within 3 mm of the mesh as the graphics card's own copy is
 * (`MeshAssetWriter::Solid`), and whole for the trusses (`MeshAssetWriter::Thin`). A posed body, such as the performer,
 * has none: its skin is worked out from its bones.
 */
namespace Perihelion
{
	/**
	 * Where a ray of light ends.
	 */
	struct FLightStop
	{
		/**
		 * How far it ran, metres.
		 */
		double Distance = 0.0;

		/**
		 * What it ended on.
		 */
		FLightPiece Piece;
	};

	/**
	 * Everything on the stage that stops light, where it stands as this is made. What stops light is every static mesh
	 * with an opaque or a masked material, so the light the stage draws as meshes of its own drops out by its material
	 * and a new prop is in by its.
	 */
	class FLightStops
	{
	public:
		/**
		 * The stops of a stage.
		 */
		explicit FLightStops(const AActor& Stage);

		/**
		 * Where a ray from a point of the stage plan along a direction of unit length ends before a reach, metres; none
		 * where it gets there. A piece may be passed over, as a light passes over its own body.
		 */
		TOptional<FLightStop> First(const FVector& Start, const FVector& Direction, double Reach, const FLightPiece& PassedOver = {}) const;

		/**
		 * The components that stop light, by name, each once.
		 */
		TArray<FString> Components() const;

		/**
		 * Their masked materials, by name, each once: such a one stops light over its whole triangle, holes and all.
		 */
		TArray<FString> MaskedMaterials() const;

	private:
		/**
		 * One piece, where it stands in Unreal's world, centimetres.
		 */
		struct FStop
		{
			/**
			 * Its triangles, in a frame of their own.
			 */
			const Chaos::FTriangleMeshImplicitObject* Triangles = nullptr;

			/**
			 * Which piece it is.
			 */
			FLightPiece Piece;

			/**
			 * Its bounds in its own frame.
			 */
			FBox Bounds = FBox(ForceInit);

			/**
			 * From its own frame to the world.
			 */
			FTransform ToWorld = FTransform::Identity;

			/**
			 * The middle of the ball round it.
			 */
			FVector Centre = FVector::ZeroVector;

			/**
			 * That ball's radius.
			 */
			double Radius = 0.0;
		};

		/**
		 * Adds a piece where it stands in the world, by its triangles, which it does not own.
		 */
		void AddPiece(const Chaos::FTriangleMeshImplicitObject& Triangles, const FLightPiece& Piece, const FTransform& ToWorld);

		/**
		 * The pieces.
		 */
		TArray<FStop> Stops;

		/**
		 * The skins of the posed bodies, which the pieces of those bodies point at.
		 */
		TArray<Chaos::FTriangleMeshImplicitObjectPtr> Skins;

		/**
		 * From the stage's frame to the world.
		 */
		FTransform StageToWorld;
	};
}

#endif
