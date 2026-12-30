#include "Image/ImagePart.h"

#include "Components/PostProcessComponent.h"

#include "Score/Opening.h"
#include "ShowFrame.h"
#include "Views.h"

namespace
{
	/**
	 * Ahead of any post-process volume of the map's own.
	 */
	constexpr float ImagePriority = 100.0f;

	/**
	 * The bloom round every light, the engine's standard bloom at its default: the veiling glare of a real lens round
	 * each lens, laser, screen and flame, which scales with the light like the glare it stands for.
	 */
	constexpr float BloomIntensity = 1.0f;

	/**
	 * The vignette, the engine's scale (0 to 1): the gentle fall-off of a fast lens wide open.
	 */
	constexpr float Vignette = 0.3f;

	/**
	 * The lens flares the brightest lights leave, soft and faint.
	 */
	constexpr float LensFlares = 0.12f;
}

void UPerihelionImagePart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	if (Image)
	{
		const float Glare = static_cast<float>(Perihelion::Opening::GlareAt(Frame.Show));
		Image->Settings.BloomIntensity = BloomIntensity * Glare;
		Image->Settings.LensFlareIntensity = LensFlares * Glare * static_cast<float>(Perihelion::Opening::FlaresAt(Frame.Show));
	}
}

void UPerihelionImagePart::Build()
{
	Image = &NewPiece<UPostProcessComponent>(TEXT("Image"), *this);

	Image->bUnbound = true;
	Image->Priority = ImagePriority;
	Image->BlendWeight = 1.0f;

	FPostProcessSettings& Settings = Image->Settings;
	Settings.bOverride_AutoExposureMethod = true;
	Settings.AutoExposureMethod = AEM_Manual;
	Settings.bOverride_AutoExposureBias = true;
	Settings.AutoExposureBias = 0.0f;

	Settings.bOverride_BloomMethod = true;
	Settings.BloomMethod = BM_SOG;
	Settings.bOverride_BloomIntensity = true;
	Settings.BloomIntensity = BloomIntensity;
	Settings.bOverride_BloomThreshold = true;
	Settings.BloomThreshold = -1.0f;

	// The motion blur takes the lens's shutter angle at this frame rate: the camera's own, so a streak lasts as long as
	// the shutter the exposure meters. The engine's default of 30 would make it twice as long.
	Settings.bOverride_MotionBlurTargetFPS = true;
	Settings.MotionBlurTargetFPS = FMath::RoundToInt32(Perihelion::ViewCamera::FrameRate);

	Settings.bOverride_VignetteIntensity = true;
	Settings.VignetteIntensity = Vignette;
	Settings.bOverride_LensFlareIntensity = true;
	Settings.LensFlareIntensity = LensFlares;

	Settings.bOverride_bMegaLights = true;
	Settings.bMegaLights = true;
}
