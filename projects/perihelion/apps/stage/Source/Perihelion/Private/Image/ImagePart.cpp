#include "Image/ImagePart.h"

#include "Components/PostProcessComponent.h"

#include "ShowFrame.h"

namespace
{
	/** Ahead of any post-process volume of the map's own. */
	constexpr float ImagePriority = 100.0f;

	/**
	 * The exposure, as a camera operator holds it for an arena show: EV100 5 (f/2.8, 1/125 s, ISO 3,200), set as stops from the engine's manual exposure at EV100 0 with no physical camera, so
	 * the Views' lenses change their depth of field and not the image's brightness. A source of about 40 nits sits at the tone curve's mid white, so the beams' shafts in the haze read; an LED
	 * wall run at 400 nits on a full white rolls off into the shoulder with its colour in the bloom, and a lens at full burns to white. Fixed, so a blackout stays black and a strobe does not pump
	 * the frame. At EV100 6.5 the wall held its colour but every shaft seen across its length sank to black (captures `r10_*`).
	 */
	constexpr float ExposureBias = -5.0f;

	/** The bloom round every light, the engine's standard bloom at its default: the veiling glare of a real lens round each lens, laser and screen. */
	constexpr float BloomIntensity = 1.0f;

	/** How much of the bloom the pyro takes away while it burns: a quarter at the fireball's height. */
	constexpr float FlameBloomDrop = 0.25f;

	/** The vignette, the engine's scale (0 to 1): the gentle fall-off of a fast lens wide open. */
	constexpr float Vignette = 0.3f;

	/** The sensor's noise at ISO 1,600, a fine grain. */
	constexpr float Grain = 0.04f;

	/** The lens flares the brightest lights leave, soft and faint. */
	constexpr float LensFlares = 0.12f;
}

void UPerihelionImagePart::Assemble()
{
	if (Image)
	{
		Image->DestroyComponent();
	}

	AActor& Owner = *GetOwner();
	const FName Name(TEXT("Image"));

	if (UObject* const Earlier = StaticFindObjectFast(nullptr, &Owner, Name))
	{
		Earlier->Rename(nullptr, GetTransientPackage(), REN_DontCreateRedirectors | REN_NonTransactional);
	}

	Image = NewObject<UPostProcessComponent>(&Owner, Name);
	Image->CreationMethod = EComponentCreationMethod::Instance;
	Image->SetupAttachment(this);
	Owner.AddInstanceComponent(Image);

	Image->bUnbound = true;
	Image->Priority = ImagePriority;
	Image->BlendWeight = 1.0f;

	FPostProcessSettings& Settings = Image->Settings;
	Settings.bOverride_AutoExposureMethod = true;
	Settings.AutoExposureMethod = AEM_Manual;
	Settings.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
	Settings.AutoExposureApplyPhysicalCameraExposure = false;
	Settings.bOverride_AutoExposureBias = true;
	Settings.AutoExposureBias = ExposureBias;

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

	if (Owner.GetWorld())
	{
		Image->RegisterComponent();
	}
}

void UPerihelionImagePart::ApplyFrame(const Perihelion::FShowFrame& Frame)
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
