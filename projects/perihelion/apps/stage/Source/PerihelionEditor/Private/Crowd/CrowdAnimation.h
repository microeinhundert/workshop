#pragma once

#include "Animation/AnimSequenceTransformProviderData.h"
#include "CoreMinimal.h"

#include "PerihelionCrowd.h"

/**
 * What the GPU animation of a crowd mesh is made of: the sequences its tracks pick from and the layers they play in
 * (`CrowdAssets::ELayer`, `CrowdAssets::SequenceOf`).
 */
namespace Perihelion::CrowdAnimation
{
	/**
	 * The repertoire's clips in order, then all of them again mirrored, left for right: a mirrored track picks its
	 * sequences from the second half.
	 */
	TArray<FAnimSequenceTransformProviderSequence> Sequences(TConstArrayView<FPerihelionCrowdMotionClip> Repertoire);

	/**
	 * The layers, in `CrowdAssets::ELayer`'s order: the body as the engine's default override layer, the others over
	 * it, the arm layers masked by the blend profile `ArmsMask`. Every one weighs 1 in the asset, since the renderer
	 * multiplies a layer's weight there into every track's own: a layer that weighs 0 here shows nothing, whatever
	 * weight the part sets a track.
	 */
	TArray<FAnimSequenceTransformProviderLayer> Layers(FName ArmsMask);
}
