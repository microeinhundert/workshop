#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

class UMaterial;
class UMaterialInstanceConstant;
class UMaterialInterface;
class UObject;
class UStaticMesh;

namespace Perihelion
{
	class FStageMeshBuilder;
	struct FSurfaceLook;
}

/** The assets the Generator writes under `Content/`, each in its own package, created in memory and saved by `Save`. */
namespace Perihelion::GeneratedAssets
{
	/** Creates the surface material at a package path: lit and opaque, usable on Nanite meshes, with its base colour, emissive colour, metallic and roughness as parameters of an `FSurfaceLook`. */
	UMaterial& CreateSurfaceMaterial(const FString& PackageName);

	/**
	 * Creates the LED wall's material at a package path: a dark panel whose light is a grid of round pixels in the given colour, computed by the stage's HLSL in `Shaders/LedWall.ush`, which a
	 * custom expression includes from the virtual folder the runtime module maps.
	 */
	UMaterial& CreateLedWallMaterial(const FString& PackageName, const FLinearColor& Colour);

	/** Creates an instance of the surface material at a package path, with the look given. */
	UMaterialInstanceConstant& CreateSurfaceInstance(const FString& PackageName, UMaterialInterface& SurfaceMaterial, const FSurfaceLook& Look);

	/**
	 * Creates a Nanite static mesh at a package path from built geometry with one material. Its fallback and ray tracing proxy keep every triangle, so the thin members of a truss neither vanish
	 * from ray-traced shadows nor from reflections (projects/perihelion/docs/research/unreal-5.9-on-apple-silicon.md#2-nanite-on-metal). Fails where the engine cannot build it.
	 */
	TValueOrError<UStaticMesh*, FString> CreateNaniteMesh(const FString& PackageName, const FStageMeshBuilder& Builder, UMaterialInterface& Material);

	/** Saves the package of an asset or a map to its file under `Content/`, once every asset build and shader compile it waits on has finished. Fails where the engine cannot write it. */
	TValueOrError<void, FString> Save(UObject& Asset);
}
