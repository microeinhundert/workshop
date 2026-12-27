#pragma once

#include "CoreMinimal.h"

namespace UE::Geometry
{
	class FDynamicMesh3;
}

/**
 * The texture coordinates of a piece of a model (`FPlanModel`), modelled in centimetres about its own origin. Every
 * piece carries two layers:
 *
 * - `MetresLayer`: the surface measured in metres (one unit a metre), u along the piece's long axis (a block face's
 *   longer side, a round piece's axis or profile, a ring's and a cable's length) and v across it, continuous across the
 *   faces of a piece wherever it can be, so a material tiles by physical size whatever the piece's size.
 * - `PieceLayer`: the piece laid out from 0 to 1, over each face of a block (u across, v down, as a screen's content
 *   reads it) and over the whole of a round piece or a cable.
 *
 * Neither layer is ever mirrored: seen from outside, u runs to the right of v's downward run on every face, so a
 * pattern with a direction (brushing, a grain, a print) reads the right way round.
 */
namespace Perihelion::SurfaceLayout
{
	/**
	 * The layer measured in metres.
	 */
	inline constexpr int32 MetresLayer = 0;

	/**
	 * The layer laid out from 0 to 1 over each face or piece.
	 */
	inline constexpr int32 PieceLayer = 1;

	/**
	 * How many layers a model carries.
	 */
	inline constexpr int32 Layers = 2;

	/**
	 * The layer in which the LED faces are laid out on the screens' atlas (`ScreenAtlas`), which the screens' meshes
	 * alone carry beside the others.
	 */
	inline constexpr int32 AtlasLayer = Layers;

	/**
	 * Lays out a box of a size (centimetres) centred on the origin, its edges possibly rounded: each triangle on the
	 * face of the box it faces most.
	 */
	void LayOutBox(UE::Geometry::FDynamicMesh3& Mesh, const FVector3d& Size);

	/**
	 * Lays out a piece revolved about the z axis from a profile of (radius, height) points (centimetres): its sides by
	 * the length along the profile and around the axis, the triangles facing along the axis (a cap, the crown of a
	 * dome) projected flat.
	 */
	void LayOutRevolved(UE::Geometry::FDynamicMesh3& Mesh, TConstArrayView<FVector2d> Profile);

	/**
	 * Lays out a piece extruded along the z axis from a closed outline (centimetres): each face of the outline by the
	 * length along z and the way round the outline, the two ends projected flat. The piece is part of a run of a whole
	 * length and starts at a distance along it, so the layout runs on from one piece to the next.
	 */
	void LayOutExtruded(UE::Geometry::FDynamicMesh3& Mesh, TConstArrayView<FVector2d> Outline, double From, double Whole);

	/**
	 * Lays out a ring about the z axis of a radius and a tube radius (centimetres): around the ring and around its
	 * tube.
	 */
	void LayOutTorus(UE::Geometry::FDynamicMesh3& Mesh, double Radius, double TubeRadius);

	/**
	 * Turns over v (to 1 - v) on every chart of a layer whose triangles are mostly mirrored, so none is: a chart is a
	 * set of triangles laid out together, given per triangle.
	 */
	void Unmirror(UE::Geometry::FDynamicMesh3& Mesh, int32 Layer, TConstArrayView<int32> ChartByTriangle);

	/**
	 * Whether a triangle's layout in a layer is mirrored in the stage plan's frame: false for every triangle a layout
	 * here writes.
	 */
	bool IsMirrored(const UE::Geometry::FDynamicMesh3& Mesh, int32 Layer, int32 Triangle);
}
