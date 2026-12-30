#include "HallSound/HeartSynth.h"
#include "HallSound/OpeningBedSynth.h"
#include "HallSound/SoundWriter.h"
#include "Kernel/GeneratorStep.h"
#include "OpeningSound.h"
#include "StageAssets.h"

/**
 * The sounds the stage plays, each computed.
 */
PERIHELION_GENERATOR_STEP(Sounds, Perihelion::StepOrder::Textures)
{
	using namespace Perihelion;

	WriteSound(Context, StageAssets::SoundPath(StageAssets::HeartSound), HeartSynth::Samples(), 1, HeartSynth::SampleRate);
	const OpeningSound::FMarks Marks = OpeningSound::Marks();
	WriteSound(Context, StageAssets::SoundPath(StageAssets::OpeningBedSound), OpeningBedSynth::Bed(Marks), OpeningBedSynth::Channels, OpeningBedSynth::SampleRate);
	WriteSound(Context, StageAssets::SoundPath(StageAssets::OpeningHitSound), OpeningBedSynth::Hit(Marks), 1, OpeningBedSynth::SampleRate);

	return MakeValue();
}
