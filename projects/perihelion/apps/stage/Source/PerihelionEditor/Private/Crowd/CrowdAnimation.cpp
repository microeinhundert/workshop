#include "Crowd/CrowdAnimation.h"

namespace Perihelion::CrowdAnimation
{
	TArray<FAnimSequenceTransformProviderSequence> Sequences(const TConstArrayView<FPerihelionCrowdMotionClip> Repertoire)
	{
		TArray<FAnimSequenceTransformProviderSequence> Sequences;

		for (const bool bIsMirrored : {false, true})
		{
			for (const FPerihelionCrowdMotionClip& Clip : Repertoire)
			{
				FAnimSequenceTransformProviderSequence& Sequence = Sequences.AddDefaulted_GetRef();
				Sequence.Sequence = Clip.Clip;
				Sequence.bMirrored = bIsMirrored;
			}
		}

		return Sequences;
	}

	TArray<FAnimSequenceTransformProviderLayer> Layers(const FName ArmsMask)
	{
		TArray<FAnimSequenceTransformProviderLayer> Layers;

		for (int32 Layer = 0; Layer < CrowdAssets::LayerCount; ++Layer)
		{
			FAnimSequenceTransformProviderLayer& Added = Layers.AddDefaulted_GetRef();

			// The base layer stays the engine's default override layer, which the builder requires.
			if (Layer != static_cast<int32>(CrowdAssets::ELayer::Body))
			{
				Added.Weight = 1.0f;
				Added.RootMotionWeight = 0.0f;
				Added.BoneMaskProfileName = CrowdAssets::IsArmsLayer(static_cast<CrowdAssets::ELayer>(Layer)) ? ArmsMask : NAME_None;
			}
		}

		return Layers;
	}
}
