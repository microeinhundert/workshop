#pragma once

#include "CoreMinimal.h"
#include "MeshDescription.h"
#include "StaticMeshAttributes.h"

namespace Perihelion
{
	/**
	 * Builds the geometry of one static mesh from solids, in centimetres and Unreal's axes, for the Generator to turn into a Nanite asset: a flat face gets its own normal, so bevels stay crisp, and a
	 * round side shares its normals around the ring, so it stays smooth, without a normal pass. Every polygon fills the one material slot `SurfaceSlot`.
	 */
	class FStageMeshBuilder
	{
	public:
		/** The material slot every polygon fills; the asset maps it to its one material. */
		static const FName SurfaceSlot;

		FStageMeshBuilder();

		FStageMeshBuilder(const FStageMeshBuilder&) = delete;
		FStageMeshBuilder& operator=(const FStageMeshBuilder&) = delete;

		/** Appends a box of the given half size around a centre, its twelve edges and eight corners cut back by the bevel. */
		void AppendBevelledBox(const FVector3f& Centre, const FVector3f& HalfSize, float Bevel);

		/** Appends a closed round tube from one point to another, smooth around its side and flat at both ends. */
		void AppendTube(const FVector3f& Start, const FVector3f& End, float Radius, int32 Segments);

		/** The geometry built so far. */
		const FMeshDescription& GetDescription() const;

	private:
		/** Appends one convex polygon, turned so that it faces the way its corners' normals point. */
		void AppendPolygon(TArray<FVector3f> Positions, TArray<FVector3f> Normals);

		/** Appends one flat convex polygon with the outward normal of its face. */
		void AppendFlatPolygon(TArray<FVector3f> Positions, const FVector3f& Normal);

		/** The vertex at a position, shared by every polygon that has a corner there. */
		FVertexID FindOrAddVertex(const FVector3f& Position);

		FMeshDescription Description;

		FStaticMeshAttributes Attributes;

		FPolygonGroupID SurfaceGroup;

		TMap<FVector3f, FVertexID> VertexAtPosition;
	};
}
