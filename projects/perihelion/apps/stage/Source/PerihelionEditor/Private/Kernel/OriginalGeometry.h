#pragma once

#include "CoreMinimal.h"

#include "Kernel/ThreeMath.h"

namespace Perihelion
{
	/** A run of a geometry's indices drawn with one material, as three.js's `addGroup(start, count, materialIndex)` records it. */
	struct FOriginalGroup
	{
		/** The first index of the run (the first vertex for a geometry without indices). */
		int32 Start = 0;

		/** The indices in the run, three per triangle. */
		int32 Count = 0;

		/** The material the run is drawn with. */
		int32 MaterialIndex = 0;
	};

	/**
	 * A three.js `BufferGeometry` in the original's space (metres, Y up, right-handed): positions, normals and texture coordinates per vertex, in single precision as three.js stores them, with
	 * triangles as index triples (or every three vertices where there are no indices) wound counter-clockwise seen from the front, and the material groups. Its transforms are three.js's, applied
	 * the same way (positions as points, normals through the inverse transpose and normalised), so a chain of them lands where the original's lands.
	 */
	struct FOriginalGeometry
	{
		/** The vertices' positions, metres. */
		TArray<FVector3f> Positions;

		/** The vertices' normals. */
		TArray<FVector3f> Normals;

		/** The vertices' texture coordinates, three.js's `uv` (v grows upward). */
		TArray<FVector2f> TextureCoordinates;

		/** The triangles' vertices, three per triangle; empty where every three vertices make a triangle. */
		TArray<int32> Indices;

		/** The material groups; empty where one material draws everything. */
		TArray<FOriginalGroup> Groups;

		/** The vertices. */
		int32 VertexCount() const;

		/** The triangles. */
		int32 TriangleCount() const;

		/** The vertex at a corner of a triangle, whether or not the geometry has indices. */
		int32 Corner(int32 Triangle, int32 CornerIndex) const;

		/** The smallest box that holds every vertex, metres. */
		FBox3f Bounds() const;

		/** Turns the geometry about the x axis, radians (three.js's `rotateX`). */
		FOriginalGeometry& RotateX(double Angle);

		/** Turns the geometry about the y axis, radians (three.js's `rotateY`). */
		FOriginalGeometry& RotateY(double Angle);

		/** Turns the geometry about the z axis, radians (three.js's `rotateZ`). */
		FOriginalGeometry& RotateZ(double Angle);

		/** Moves the geometry, metres (three.js's `translate`). */
		FOriginalGeometry& Translate(const FVector& Offset);

		/** Scales the geometry along its axes (three.js's `scale`). */
		FOriginalGeometry& Scale(const FVector& Factors);

		/** Turns the geometry by a quaternion of the original's space (three.js's `applyQuaternion`). */
		FOriginalGeometry& ApplyQuaternion(const FQuat& Rotation);

		/** Applies a three.js matrix, as three.js's `applyMatrix4`. */
		FOriginalGeometry& ApplyMatrix(const ThreeMath::FMatrix4& Matrix);

		/** Recomputes every normal from the triangles, as three.js's `computeVertexNormals`: a shared vertex averages its triangles' area-weighted normals. */
		FOriginalGeometry& ComputeVertexNormals();

		/** Appends another geometry's vertices and triangles, offsetting its indices and groups; a geometry without indices gets them. */
		FOriginalGeometry& Append(const FOriginalGeometry& Other);
	};
}
