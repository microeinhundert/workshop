#include "Venue/ScreenSpillPart.h"

#include "Components/RectLightComponent.h"

#include "Crowd/CrowdLayout.h"
#include "Score/Opening.h"
#include "ScreenLuminance.h"
#include "ShowFrame.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * How high over the floor the lights hang, metres: under the rig, and out of every View's picture of the stage.
	 */
	constexpr double Height = 9.0;

	/**
	 * How far across the hall a light and the next stand apart, metres, and how wide each is.
	 */
	constexpr double Across = 14.0;

	/**
	 * How deep into the audience a light reaches from its first row, metres.
	 */
	constexpr double Depth = 8.0;

	/**
	 * How far a light reaches, metres.
	 */
	constexpr double Reach = 18.0;

	/**
	 * The lumens the middle light has for each nit of the LED
	 * wall's mean: about the light of the prototype's front rows.
	 */
	constexpr double WallLumensPerNit = 5500.0;

	/**
	 * The same of the outer ones for the wings', whose light spreads wider.
	 */
	constexpr double WingLumensPerNit = 4000.0;

	/**
	 * The light under which one counts as out, lumens.
	 */
	constexpr double Out = 10.0;
}

void UPerihelionScreenSpillPart::Build()
{
	Lights.Reset();

	for (const double Side : {-1.0, 0.0, 1.0})
	{
		URectLightComponent& Light = NewPiece<URectLightComponent>(*FString::Printf(TEXT("ScreenSpill%d"), Lights.Num()), *this);
		// A rectangular light shines along its x, is as wide as its y and as high as its z.
		Light.SetRelativeLocationAndRotation(StageSpace::Position(FVector(Side * Across, Height, CrowdLayout::FrontEdge + Depth / 2.0)), FRotationMatrix::MakeFromXY(-FVector::UpVector, StageSpace::Direction(FVector::XAxisVector)).ToQuat());
		Light.SetMobility(EComponentMobility::Movable);
		Light.SetIntensityUnits(ELightUnits::Lumens);
		Light.SetSourceWidth(static_cast<float>(Across * StageSpace::CentimetresPerMetre));
		Light.SetSourceHeight(static_cast<float>(Depth * StageSpace::CentimetresPerMetre));
		Light.SetAttenuationRadius(static_cast<float>(Reach * StageSpace::CentimetresPerMetre));
		Light.SetCastShadows(false);
		Light.SetVolumetricScatteringIntensity(0.0f);
		Light.SetIndirectLightingIntensity(0.0f);
		Light.SetSpecularScale(0.0f);
		Light.SetVisibility(false);
		Lights.Add(&Light);
	}
}

void UPerihelionScreenSpillPart::ShowFrame(const FShowFrame& Frame)
{
	const Opening::FScreenGlow Glow = Opening::GlowAt(Frame.Show, Frame.Picture);
	const FLinearColor OnWings = Glow.Wings * static_cast<float>(WingLumensPerNit * Glow.WingsOnRows);
	const FLinearColor Given[] = {OnWings * static_cast<float>(Glow.OnLeft), Glow.Wall * static_cast<float>(WallLumensPerNit * Glow.WallOnRows), OnWings};
	const double Nits = ScreenLuminance::LedWall * Frame.Show.Screens.WallLevel;

	for (int32 Index = 0; Index < Lights.Num(); ++Index)
	{
		URectLightComponent& Light = *Lights[Index];
		// A light's colour holds shares: the brightest channel's rides on the intensity.
		const float Brightest = FMath::Max3(Given[Index].R, Given[Index].G, Given[Index].B);
		const double Lumens = Nits * Brightest;
		const bool bIsLit = Lumens >= Out;

		if (Light.IsVisible() != bIsLit)
		{
			Light.SetVisibility(bIsLit);
		}

		if (bIsLit)
		{
			Light.SetLightColor(Given[Index] * (1.0f / Brightest));
			Light.SetIntensity(static_cast<float>(Lumens));
		}
	}
}
