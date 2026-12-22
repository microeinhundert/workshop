#pragma once

#include "CoreMinimal.h"
#include "Misc/Optional.h"
#include "Templates/ValueOrError.h"

#include "Kernel/MaterialGraph.h"

class UMaterialInterface;
class UTexture;

namespace Perihelion
{
	class FGeneratorContext;

	/**
	 * The graph pieces the surface, finish and screen materials share.
	 */
	namespace SurfaceGraph
	{
		/**
		 * The surface's point in the stage plan's metres, float3: across from the centre line, up from the deck, toward
		 * the audience (`StageSpace`'s frame, ADR 0035).
		 */
		FGraphValue PlanPoint(FMaterialGraph& Graph);

		/**
		 * The plan's across and up, float2: a point of a screen that faces the audience, as the LED wall and its wings
		 * do.
		 */
		FGraphValue PlanFacingAudience(FMaterialGraph& Graph);

		/**
		 * The texture the Textures step baked under a name; fails, saying why, where the run has not baked it.
		 */
		TValueOrError<UTexture*, FString> FindTexture(FGeneratorContext& Context, const TCHAR* Name);

		/**
		 * The textures under a list of names, in order; fails at the first the run has not baked.
		 */
		TValueOrError<TArray<UTexture*>, FString> FindTextures(FGeneratorContext& Context, TConstArrayView<const TCHAR*> Names);

		/**
		 * A surface's look, before its life on the road or after it.
		 */
		struct FSurfaceLook
		{
			/**
			 * Its colour, linear, float3.
			 */
			FGraphValue BaseColor;

			/**
			 * Its roughness, 0 to 1.
			 */
			FGraphValue Roughness;

			/**
			 * How much of it is bare metal, 0 to 1; none for a master no surface of which is metal.
			 */
			TOptional<FGraphValue> Metallic;
		};

		/**
		 * A surface after a season of touring, at its first texture coordinate in metres: its colour and roughness
		 * varied by a grain read at two scales that never line up, fine scratches, dust settled on the faces that look
		 * up, and the smudges of hands on what is touched. Each is an instance's parameter (`AlbedoVariation`,
		 * `RoughnessVariation`, `ScratchAmount`, `ScratchColor`, `DustAmount`, `SmudgeAmount`), none of them on by more
		 * than its real share; dust and scratches are dielectric, so they take the metal out where they lie.
		 */
		FSurfaceLook Weathered(FMaterialGraph& Graph, UTexture& Grain, UTexture& Smudge, const FGraphValue& Metres, const FSurfaceLook& Look);

		/**
		 * A normal map's normal laid over another's, the detail's slopes added to the base's: tangent space, float3.
		 */
		FGraphValue DetailedNormal(FMaterialGraph& Graph, const FGraphValue& Base, const FGraphValue& Detail, const FGraphValue& DetailStrength);

		/**
		 * The texture coordinate that holds metres on every surface and finish face (u along the part's long axis), so
		 * a texture of a known size repeats at its real size; a screen's holds 0 to 1.
		 */
		inline constexpr int32 MetresChannel = 0;
	}
}
