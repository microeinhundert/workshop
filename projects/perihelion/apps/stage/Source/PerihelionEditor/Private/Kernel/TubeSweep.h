#pragma once

#include "CoreMinimal.h"
#include "DynamicMesh/DynamicMesh3.h"

namespace Perihelion::TubeSweep
{
	/**
	 * A round tube of a radius along a polyline (centimetres), its ends capped flat: rings of sides square to the line,
	 * turned from one to the next by the least rotation (a rotation-minimising frame, by double reflection), so the
	 * tube never twists. Its normals are smooth around it and hard at the caps, and both texture coordinate layers are
	 * laid out as `SurfaceLayout` lays a piece out: u along the tube, v around it.
	 */
	UE::Geometry::FDynamicMesh3 Sweep(TConstArrayView<FVector3d> Line, double Radius, int32 Sides, int32 Material);
}
