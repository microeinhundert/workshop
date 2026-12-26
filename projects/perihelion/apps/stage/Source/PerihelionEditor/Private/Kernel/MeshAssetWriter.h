#pragma once

#include "CoreMinimal.h"
#include "MeshDescription.h"
#include "Templates/ValueOrError.h"

#include "Kernel/MeshAssetSettings.h"
#include "Kernel/MeshSlot.h"

class UStaticMesh;

namespace Perihelion
{
	class FGeneratorContext;

	namespace MeshAssetWriter
	{
		/**
		 * An opaque body's mesh: Nanite, with its fallback and what ray tracing sees of it within 3 mm, the smallest
		 * rounding of an edge a shadow or reflection shows.
		 */
		inline constexpr FMeshAssetSettings Solid{};

		/**
		 * An opaque lattice of members a few centimetres thin (tubes, rods, cables): Nanite, its fallback keeping every
		 * triangle, and ray tracing seeing it within 1 mm, a tenth of its thinnest brace, so no member drops out of
		 * ray-traced shadows while the tessellation finer than that and the 4 mm weld beads leave the proxy.
		 */
		inline constexpr FMeshAssetSettings Thin{.bKeepsEveryTriangle = true, .RayTracingError = 0.001};

		/**
		 * The engine's relative error for a mesh's fallback or ray tracing proxy that strays by at most an error,
		 * metres: the Nanite builder reads its relative error as a share, in hundredths, of the root of the mesh's area
		 * (twice the area of its triangles or the area of its bounds' box, whichever is less; `NaniteBuilder.cpp`).
		 */
		double RelativeErrorFor(const FMeshDescription& Description, double Error);

		/**
		 * A mesh Nanite does not render: the screens and emitters, which light the stage as emissive light sources, and
		 * a face whose material shades with screen derivatives.
		 */
		inline constexpr FMeshAssetSettings NotNanite{.bIsNanite = false};

		/**
		 * An LED screen's mesh: not Nanite either, and exact on the screens' atlas (`ScreenAtlas`).
		 */
		inline constexpr FMeshAssetSettings Screen{.bIsNanite = false, .bKeepsCoordinatesWhole = true};

		/**
		 * Every finish's slot, by material id (`FinishMaterialId`): each `MaterialSlot` of its material instance.
		 */
		TArray<FMeshSlot> FinishSlots();

		/**
		 * The slot a material draws, named as the material is (`M_Wall`'s slot is `M_Wall`), laid out on faces where
		 * `StageAssets::IsLaidOutOnFace` says so (the LED wall in metres from each face's corner) and in metres
		 * otherwise (the fair-faced concrete from each face's corner too).
		 */
		FMeshSlot MaterialSlot(const FString& Material);

		/**
		 * Builds a static mesh asset at `StageAssets::MeshPath(Name)` from a mesh description (normals as given, no
		 * light map UVs, tangents from the build), each polygon group drawn with the material its slot names. The
		 * build's derived data is keyed by the description's hash, so the same description builds the same asset.
		 * Fails, saying why, where a polygon group has no slot, the run has no material for a slot, or the engine
		 * cannot build the mesh.
		 */
		TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, FStringView Name, const FMeshDescription& Description, TConstArrayView<FMeshSlot> Slots, const FMeshAssetSettings& Settings);
	}
}
