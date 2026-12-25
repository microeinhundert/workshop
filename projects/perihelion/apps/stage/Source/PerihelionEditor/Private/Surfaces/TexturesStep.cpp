#include "Kernel/GeneratorStep.h"
#include "Surfaces/SurfaceTextures.h"
#include "Surfaces/TextureBaker.h"

/**
 * The textures of the stage's surfaces and screens: joints, grain, relief and diodes, baked from their patterns with
 * the engine's mips.
 */
PERIHELION_GENERATOR_STEP(Textures, Perihelion::StepOrder::Textures)
{
	for (const Perihelion::FTexturePattern& Pattern : Perihelion::SurfaceTextures::Patterns())
	{
		const TValueOrError<UTexture2D*, FString> Baked = Perihelion::TextureBaker::Bake(Context, Pattern);

		if (Baked.HasError())
		{
			return MakeError(Baked.GetError());
		}
	}

	return MakeValue();
}
