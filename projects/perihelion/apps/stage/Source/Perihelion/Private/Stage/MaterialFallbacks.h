#pragma once

#include "CoreMinimal.h"

class UWorld;

/**
 * The materials the renderer draws with the engine's default material instead, because their shaders failed to compile
 * ("Failed to compile Material …, Default Material will be used in game", which the engine logs only as a warning): a
 * capture taken then shows a grey surface where the material belongs, so the stage names each one in an error and asks
 * the run to end with 1.
 */
namespace Perihelion::MaterialFallbacks
{
	/**
	 * Where a material's shaders stand: failed (compiled with errors, so the default material stands in), or anything
	 * else, compiled or still on its way.
	 */
	enum class ECompile : uint8
	{
		Pending,
		Compiled,
		Failed,
	};

	/**
	 * The paths of the materials that failed and are not in `Reported` yet, in order, once each; adds them to
	 * `Reported`.
	 */
	TArray<FString> NewlyFailed(TConstArrayView<TPair<FString, ECompile>> Materials, TSet<FString>& Reported);

	/**
	 * Where every material a primitive of the world draws with stands, by its path, on the shader platform the world's
	 * scene renders with.
	 */
	TArray<TPair<FString, ECompile>> MaterialsOf(const UWorld& World);
}
