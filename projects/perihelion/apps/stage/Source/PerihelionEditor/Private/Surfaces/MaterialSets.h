#pragma once

#include "CoreMinimal.h"
#include "Templates/ValueOrError.h"

class UMaterialInterface;

namespace Perihelion
{
	class FGeneratorContext;

	/**
	 * The written materials of one run, which the Materials step compiles together once they are all written.
	 */
	using FWrittenMaterials = TArray<UMaterialInterface*>;

	namespace FinishMaterials
	{
		/**
		 * Writes the finish master and an instance per finish (`EFinish`), the equipment's materials.
		 */
		TValueOrError<void, FString> Write(FGeneratorContext& Context, FWrittenMaterials& Written);
	}

	namespace SurfaceMaterials
	{
		/**
		 * Writes the surface master and an instance per surface of the stage and the hall.
		 */
		TValueOrError<void, FString> Write(FGeneratorContext& Context, FWrittenMaterials& Written);
	}

	namespace ScreenMaterials
	{
		/**
		 * Writes the stage's light sources drawn as screens: the LED wall, the ribbons, the edge lights, the spine, the
		 * canopy, the strips, the strobes' faces and the pixel lines'.
		 */
		TValueOrError<void, FString> Write(FGeneratorContext& Context, FWrittenMaterials& Written);
	}
}
