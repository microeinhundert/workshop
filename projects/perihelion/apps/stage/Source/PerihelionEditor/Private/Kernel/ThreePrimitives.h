#pragma once

#include "CoreMinimal.h"

#include "Kernel/OriginalGeometry.h"

namespace Perihelion
{
	class FCatmullRomCurve3;
	class FShape2d;

	/** The options of an extrusion, three.js's `ExtrudeGeometry` options without a path, with its defaults. */
	struct FExtrudeOptions
	{
		/** The segments each curve of the shape is divided into. */
		int32 CurveSegments = 12;

		/** The segments along the depth. */
		int32 Steps = 1;

		/** The depth along +z, metres. */
		double Depth = 1.0;

		/** Whether the front and back are bevelled. */
		bool bIsBevelEnabled = true;

		/** How deep the bevel reaches into the shape's depth, metres. */
		double BevelThickness = 0.2;

		/** How far the bevel reaches out from the outline, metres; three.js's default is the thickness less 0.1. */
		TOptional<double> BevelSize;

		/** How far the outline is offset before bevelling, metres. */
		double BevelOffset = 0.0;

		/** The bevel's layers. */
		int32 BevelSegments = 3;
	};

	/**
	 * The three.js r179 geometries the original builds with, and its `bevel`, each reproducing three.js's vertices, their order, normals, texture coordinates, triangles and groups for the same
	 * arguments; the arguments, their order and their defaults are three.js's, so a call reads as the original's. A finer tessellation is the caller's: pass `FTessellation`'s counts.
	 */
	namespace ThreePrimitives
	{
		/** `BoxGeometry`: a box centred on the origin, one group per face in the order +x, -x, +y, -y, +z, -z. */
		FOriginalGeometry Box(double Width = 1.0, double Height = 1.0, double Depth = 1.0, int32 WidthSegments = 1, int32 HeightSegments = 1, int32 DepthSegments = 1);

		/**
		 * The original's `bevel(a, b, c, r, steps)` (line 234): a box of 2·steps+1 segments per axis whose vertices are pushed onto spheres of the given radius around a core clamped inside the
		 * box, with each normal pointing away from its core, so its edges and corners are rounded.
		 */
		FOriginalGeometry Bevel(double A, double B, double C, double Radius, int32 Steps = 3);

		/** `CylinderGeometry`: a cylinder or cone along y centred on the origin, the side in group 0, the top cap in 1 and the bottom cap in 2. */
		FOriginalGeometry Cylinder(double RadiusTop = 1.0, double RadiusBottom = 1.0, double Height = 1.0, int32 RadialSegments = 32, int32 HeightSegments = 1, bool bIsOpenEnded = false, double ThetaStart = 0.0, double ThetaLength = UE_DOUBLE_TWO_PI);

		/** `SphereGeometry`: a sphere or a part of one, phi around y and theta down from +y. */
		FOriginalGeometry Sphere(double Radius = 1.0, int32 WidthSegments = 32, int32 HeightSegments = 16, double PhiStart = 0.0, double PhiLength = UE_DOUBLE_TWO_PI, double ThetaStart = 0.0, double ThetaLength = UE_DOUBLE_PI);

		/** `TorusGeometry`: a ring in the XY plane around z. */
		FOriginalGeometry Torus(double Radius = 1.0, double Tube = 0.4, int32 RadialSegments = 12, int32 TubularSegments = 48, double Arc = UE_DOUBLE_TWO_PI);

		/** `LatheGeometry`: a profile of (radius, y) points turned about y. */
		FOriginalGeometry Lathe(TConstArrayView<FVector2D> Points, int32 Segments = 12, double PhiStart = 0.0, double PhiLength = UE_DOUBLE_TWO_PI);

		/** `TubeGeometry`: a round tube along a curve, its rings placed by arc length and turned by the curve's Frenet frames. */
		FOriginalGeometry Tube(const FCatmullRomCurve3& Path, int32 TubularSegments = 64, double Radius = 1.0, int32 RadialSegments = 8, bool bIsClosed = false);

		/** `ExtrudeGeometry`: a shape extruded along +z with bevelled caps, the caps in group 0 and the sides in group 1, every triangle with its own flat normal. */
		FOriginalGeometry Extrude(const FShape2d& Shape, const FExtrudeOptions& Options);

		/** `PlaneGeometry`: a plane in XY facing +z, centred on the origin. */
		FOriginalGeometry Plane(double Width = 1.0, double Height = 1.0, int32 WidthSegments = 1, int32 HeightSegments = 1);

		/** `SplineCurve(points).getPoints(divisions)`: the given divisions of a 2D Catmull-Rom spline through the points, both ends included. */
		TArray<FVector2D> SplinePoints(TConstArrayView<FVector2D> Points, int32 Divisions = 5);
	}
}
