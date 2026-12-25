#pragma once

#include "CoreMinimal.h"
#include "DynamicMesh/DynamicMesh3.h"

/**
 * Turns a form, a function that says how far a point lies outside it, into a mesh: the engine's marching cubes find
 * its surface, and the form's own slope gives the normals, so a coarse mesh still shades as the smooth form.
 */
namespace Perihelion::FormMesher
{
	/**
	 * How far a point lies outside a form, centimetres; called from many threads at once.
	 */
	using FForm = TFunction<double(const FVector& Point)>;

	/**
	 * The direction a form's surface faces at a point, of length 1.
	 */
	FVector Facing(const FForm& Form, const FVector& Point);

	/**
	 * The closed surface of a form inside a box, meshed over cells of a size, centimetres, then thinned to a number of
	 * triangles, each vertex on the form.
	 */
	UE::Geometry::FDynamicMesh3 Closed(const FForm& Form, const FBox& Bounds, double CellSize, int32 Triangles);

	/**
	 * The part of a form's surface a second function keeps (where it is below 0), as an open sheet of even triangles
	 * with edges of a length, centimetres, its borders lying where the second function is 0: a garment's cut from the
	 * body's form.
	 */
	UE::Geometry::FDynamicMesh3 Sheet(const FForm& Form, const FForm& Cut, const FBox& Bounds, double EdgeLength);

	/**
	 * Thins a mesh to a number of triangles by its shape alone and drops its layers: the engine's thinning reads memory
	 * nobody wrote where it weighs or carries layers, so two runs would write two meshes.
	 */
	void Thin(UE::Geometry::FDynamicMesh3& Mesh, int32 Triangles);

	/**
	 * Splits the edges of a closed mesh of a form that are longer than a length, centimetres, where a place asks for
	 * it, and lays the new vertices on the form; shades it anew.
	 */
	void Refine(UE::Geometry::FDynamicMesh3& Mesh, const FForm& Form, double EdgeLength, const TFunctionRef<bool(const FVector& Point)>& IsFine);

	/**
	 * Gives every vertex of a mesh the form's own facing as its normal.
	 */
	void ShadeAs(UE::Geometry::FDynamicMesh3& Mesh, const FForm& Form);
}
