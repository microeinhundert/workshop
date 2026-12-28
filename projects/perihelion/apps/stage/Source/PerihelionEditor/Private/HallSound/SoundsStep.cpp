#include "HallSound/HeartSynth.h"
#include "HallSound/SoundWriter.h"
#include "Kernel/GeneratorStep.h"
#include "StageAssets.h"

/**
 * The sounds the stage plays, each computed.
 */
PERIHELION_GENERATOR_STEP(Sounds, Perihelion::StepOrder::Textures)
{
	using namespace Perihelion;

	WriteSound(Context, StageAssets::SoundPath(StageAssets::HeartSound), HeartSynth::Samples(), 1, HeartSynth::SampleRate);

	return MakeValue();
}
