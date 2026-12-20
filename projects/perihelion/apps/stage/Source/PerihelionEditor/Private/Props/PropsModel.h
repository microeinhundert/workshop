#pragma once

#include "CoreMinimal.h"
#include "UObject/StrongObjectPtr.h"

#include "Finish.h"

class UDynamicMesh;

namespace Perihelion
{
	/** The material id of a finish in a mesh whose slots are `MeshAssetWriter::FinishSlots()`, one per finish in `EFinish`'s order. */
	constexpr int32 FinishId(const EFinish Finish)
	{
		return static_cast<int32>(Finish);
	}

	/**
	 * A prop being modelled with Geometry Script, in the stage plan's frame (metres; x across the stage, y up, z toward the audience). Each call adds one machined or formed piece by its design
	 * dimensions, rounded, bevelled and tessellated as the engine's modelling tools make it, with the material id it is drawn with; `PropsMeshAsset` carries the result into a static mesh.
	 */
	class FPropsModel
	{
	public:
		FPropsModel();

		/** The mesh modelled so far. */
		UDynamicMesh& Mesh() const;

		/** The segments around a round piece of a radius, metres: a facet no longer than 5 mm, 16 to 384, a multiple of four. */
		static int32 Segments(double Radius);

		/** Adds a box of a size centred on a point and turned, its edges rounded with a radius (none at 0). */
		void Block(const FVector& Centre, const FVector& Size, double EdgeRadius, int32 Material, const FQuat& Rotation = FQuat::Identity);

		/** Adds a round bar of a radius from one point to another, its ends capped. */
		void Rod(const FVector& Start, const FVector& End, double Radius, int32 Material, int32 Sides = 0);

		/** Adds a disc or short cylinder of a radius and a thickness centred on a point, its axis along a direction, its rims rounded with a radius. */
		void Drum(const FVector& Centre, const FVector& Axis, double Radius, double Thickness, double EdgeRadius, int32 Material, int32 Sides = 0);

		/** Adds a ring of a tube radius around an axis through a point. */
		void Ring(const FVector& Centre, const FVector& Axis, double Radius, double TubeRadius, int32 Material);

		/**
		 * Adds a turned piece: an open profile of (radius, height) points, revolved about an axis through a point, its hard edges kept where the profile turns by more than 30 degrees. The profile is
		 * a polyline; `SmoothProfile` rounds a designer's control points into one.
		 */
		void Turned(const FVector& Base, const FVector& Axis, TConstArrayView<FVector2D> Profile, int32 Material, int32 Sides = 0);

		/** Adds a cable or hose of a radius along a smooth curve through points. */
		void Cable(TConstArrayView<FVector> Points, double Radius, int32 Material);

		/** Adds a one-sided rectangle of a size in the placement's xy plane, facing its +z, with a grid of steps across it. */
		void Plane(const FVector2D& Size, const FTransform& Placement, int32 Material, int32 StepsAcross = 0, int32 StepsUp = 0);

		/** Adds another model, placed. */
		void Append(const FPropsModel& Other, const FTransform& Placement);

		/** A smooth curve through control points (a Catmull-Rom spline), sampled at about a step apart, the first and last points kept. */
		static TArray<FVector> SmoothCurve(TConstArrayView<FVector> Points, double Step);

		/** A smooth profile through (radius, height) control points, sampled at about a step apart. */
		static TArray<FVector2D> SmoothProfile(TConstArrayView<FVector2D> Points, double Step);

		/** A rectangle's outline of a size centred on the origin, its corners rounded with a radius. */
		static TArray<FVector2D> RoundedRectangle(const FVector2D& Size, double CornerRadius);

	private:
		/** Rounds every edge between faces meeting at more than 40 degrees of a mesh with a radius, and splits its normals there. */
		static void RoundEdges(UDynamicMesh& Mesh, double EdgeRadius);

		/** The mesh being modelled. */
		TStrongObjectPtr<UDynamicMesh> Target;

		/** The rounded boxes made so far, by size, radius and material, which a repeated piece reuses. */
		TMap<FString, TStrongObjectPtr<UDynamicMesh>> RoundedBlocks;
	};
}
