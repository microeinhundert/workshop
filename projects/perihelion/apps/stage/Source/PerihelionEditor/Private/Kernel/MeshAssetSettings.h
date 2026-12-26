#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * How a mesh asset is built: `MeshAssetWriter::Solid`, `Thin`, `NotNanite` or `Screen`.
	 */
	struct FMeshAssetSettings
	{
		/**
		 * Whether Nanite renders the mesh: every opaque mesh of the stage.
		 */
		bool bIsNanite = true;

		/**
		 * Whether the mesh's Nanite fallback keeps every triangle: for lattices of members a few centimetres thin
		 * (truss tubes, rods, cables), which a fallback reduced by the engine's measure loses.
		 */
		bool bKeepsEveryTriangle = false;

		/**
		 * How far the mesh's ray tracing proxy, all that ray-traced shadows, reflections and Lumen see of it, may stray
		 * from the mesh, metres. The engine's own measure (2 % of the root of the mesh's area) strays by centimetres on
		 * a lattice, which drops its thin members from the shadows the spot lights cast through it
		 * (`projects/perihelion/docs/research/unreal-5.9-on-apple-silicon.md#2-nanite-on-metal`), and by decimetres on
		 * a body as wide as the stage, while keeping every triangle keeps tessellation and welds no ray resolves.
		 *
		 * The mesh's fallback, which its collision is, is held to the same error, unless it keeps every triangle: the
		 * two copies answer where light ends, on the graphics card and on the processor, and a rail one of them lacked
		 * would part them.
		 */
		double RayTracingError = 0.003;

		/**
		 * How far a material's world position offset may move the mesh's vertices, centimetres: the mesh's bounds grow
		 * by it on every side.
		 */
		double MaxWorldPositionOffset = 0.0;

		/**
		 * Whether the mesh keeps its texture coordinates whole: for one that lies on the screens' atlas, whose texels
		 * the half precision of a mesh's coordinates cannot tell apart.
		 */
		bool bKeepsCoordinatesWhole = false;
	};
}
