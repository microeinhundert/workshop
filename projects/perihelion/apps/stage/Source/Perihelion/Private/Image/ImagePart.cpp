#include "Image/ImagePart.h"

#include "Components/PostProcessComponent.h"

#include "Image/ImageExposure.h"
#include "PerihelionStage.h"
#include "ShowFrame.h"

namespace
{
	/**
	 * Ahead of any post-process volume of the map's own.
	 */
	constexpr float ImagePriority = 100.0f;

	/**
	 * The bloom round every light, the engine's standard bloom at its default: the veiling glare of a real lens round
	 * each lens, laser and screen.
	 */
	constexpr float BloomIntensity = 1.0f;

	/**
	 * How much of the bloom the pyro takes away while it burns: a quarter at the fireball's height.
	 */
	constexpr float FlameBloomDrop = 0.25f;

	/**
	 * The vignette, the engine's scale (0 to 1): the gentle fall-off of a fast lens wide open.
	 */
	constexpr float Vignette = 0.3f;

	/**
	 * The sensor's noise at ISO 1,600, a fine grain.
	 */
	constexpr float Grain = 0.04f;

	/**
	 * The lens flares the brightest lights leave, soft and faint.
	 */
	constexpr float LensFlares = 0.12f;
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
	Settings.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
	Settings.AutoExposureApplyPhysicalCameraExposure = false;
	Settings.bOverride_AutoExposureBias = true;
	Settings.AutoExposureBias = Perihelion::ImageExposure::Bias(Perihelion::ImageExposure::Ev100(EPerihelionView::Floor));

	Settings.bOverride_BloomMethod = true;
	Settings.BloomMethod = BM_SOG;
	Settings.bOverride_BloomIntensity = true;
	Settings.BloomIntensity = BloomIntensity;
	Settings.bOverride_BloomThreshold = true;
	Settings.BloomThreshold = -1.0f;

	Settings.bOverride_VignetteIntensity = true;
	Settings.VignetteIntensity = Vignette;
	Settings.bOverride_FilmGrainIntensity = true;
	Settings.FilmGrainIntensity = Grain;
	Settings.bOverride_LensFlareIntensity = true;
	Settings.LensFlareIntensity = LensFlares;

	Settings.bOverride_bMegaLights = true;
	Settings.bMegaLights = true;
}

UPerihelionImagePart::UPerihelionImagePart()
{
	PrimaryComponentTick.bCanEverTick = true;
}

void UPerihelionImagePart::TickComponent(const float DeltaTime, const ELevelTick TickType, FActorComponentTickFunction* const ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	const APerihelionStage* const Stage = Cast<APerihelionStage>(GetOwner());

	if (!Image || !Stage)
	{
		return;
	}

	const float Bias = Perihelion::ImageExposure::Bias(Perihelion::ImageExposure::Ev100(Stage->GetState().View));

	if (Image->Settings.AutoExposureBias != Bias)
	{
		Image->Settings.AutoExposureBias = Bias;
	}
}

void UPerihelionImagePart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	if (!Image)
	{
		return;
	}

	const float Bloom = BloomIntensity * (1.0f - FlameBloomDrop * static_cast<float>(FMath::Clamp(Frame.Show.Effects.FlameLevel, 0.0, 1.0)));

	if (Image->Settings.BloomIntensity != Bloom)
	{
		Image->Settings.BloomIntensity = Bloom;
	}
}
