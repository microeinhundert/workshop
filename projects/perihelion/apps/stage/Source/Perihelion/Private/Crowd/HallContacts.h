#pragma once

#include "CoreMinimal.h"

#if WITH_EDITOR

#include "Crowd/BodyVolumes.h"

class AActor;
class UPrimitiveComponent;

namespace Chaos
{
	class FTriangleMeshImplicitObject;
}

/**
 * What of the hall stands where people do, and whether a body passes through it: the barriers, the desks, the booth, a
 * truss's foot, by the triangles of their own collision, the engine's simplified copy of each mesh within 3 mm of it.
 */
namespace Perihelion::HallContacts
{
	/**
	 * Where a body went into a piece of the hall.
	 */
	struct FMeeting
	{
		/**
		 * The bar of the body, by its place among them.
		 */
		int32 Volume = 0;

		/**
		 * The piece's name; empty where nothing was met.
		 */
		FString Piece;

		/**
		 * How deep, centimetres.
		 */
		float Depth = 0.0f;

		/**
		 * Where, in Unreal's world.
		 */
		FVector3f Where = FVector3f::ZeroVector;
	};

	/**
	 * The triangles somebody who stands at a place can meet.
	 */
	struct FNearby
	{
		/**
		 * The triangles, by their places among the hall's.
		 */
		TArray<int32> Faces;

		/**
		 * The boxes round each run of `FacesPerBox` of them, in their order: a bar that misses a box misses all in it.
		 */
		TArray<FBox> Boxes;
	};

	/**
	 * How many triangles share a box: those of a mesh that follow each other lie side by side.
	 */
	constexpr int32 FacesPerBox = 16;

	/**
	 * The solid pieces of a stage in the part of the hall people stand in, but for the floor under their feet.
	 */
	class FHall
	{
	public:
		/**
		 * Gathers the pieces inside a box of the stage plan, metres. The stage has to be built.
		 */
		FHall(const AActor& Stage, const FBox& PlanBox);

		/**
		 * The pieces gathered, by name, each once.
		 */
		TArray<FString> Pieces() const;

		/**
		 * The triangles within a distance of a place on the floor, centimetres
		 * of Unreal's world: what somebody who stands there can meet.
		 */
		FNearby Near(const FVector& Place, double Distance) const;

		/**
		 * The deepest a posed body goes into some of the triangles.
		 */
		FMeeting Deepest(TConstArrayView<FPosedVolume> Posed, const FNearby& Among) const;

	private:
		/**
		 * One triangle where it stands, centimetres.
		 */
		struct FFace
		{
			/**
			 * Its corners.
			 */
			FVector Corners[3];

			/**
			 * The piece it is of.
			 */
			int32 Piece = 0;

			/**
			 * The box round it.
			 */
			FBox Bounds = FBox(ForceInit);
		};

		/**
		 * Gathers the triangles of a mesh that stands somewhere in the world, those
		 * inside a box of the world and not of the floor, as a piece of a name.
		 */
		void Gather(const FString& Piece, const Chaos::FTriangleMeshImplicitObject& Mesh, const FTransform& ToWorld, const FBox& Box);

		/**
		 * The triangles.
		 */
		TArray<FFace> Faces;

		/**
		 * The pieces' names.
		 */
		TArray<FString> Names;
	};
}

#endif
