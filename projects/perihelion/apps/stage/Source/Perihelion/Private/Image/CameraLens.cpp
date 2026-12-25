#include "Image/CameraLens.h"

#include "CineCameraComponent.h"

#include "Image/SensorNoise.h"
#include "ViewExposure.h"

namespace Perihelion::CameraLens
{
	namespace
	{
		/**
		 * How far the engine's grain texture strays from its mean, a standard deviation as a share of it, measured on
		 * even tones of a capture: at an intensity of 1 the grain lays that much noise over a tone.
		 */
		constexpr double GrainDeviation = 0.15;

		/**
		 * The tone the engine has blended the shadows' grain into the middle tones' by, a share of white: a grey card.
		 */
		constexpr float MiddleTonesFrom = 0.18f;
	}

	void Expose(UCineCameraComponent& Camera, const FCameraExposure& Exposure)
	{
		FPostProcessSettings& Settings = Camera.PostProcessSettings;
		Settings.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
		Settings.AutoExposureApplyPhysicalCameraExposure = true;
		Settings.bOverride_CameraShutterSpeed = true;
		Settings.CameraShutterSpeed = static_cast<float>(1.0 / ViewCamera::ShutterSeconds);
		Settings.bOverride_CameraISO = true;
		Settings.CameraISO = static_cast<float>(Exposure.Iso);
		Camera.SetCurrentAperture(static_cast<float>(Exposure.Aperture));
	}

	void Grain(UCineCameraComponent& Camera, const FPictureNoise& Noise)
	{
		FPostProcessSettings& Settings = Camera.PostProcessSettings;
		Settings.bOverride_FilmGrainIntensity = true;
		Settings.FilmGrainIntensity = 1.0f;
		Settings.bOverride_FilmGrainIntensityShadows = true;
		Settings.FilmGrainIntensityShadows = static_cast<float>(Noise.Shadows / GrainDeviation);
		Settings.bOverride_FilmGrainIntensityMidtones = true;
		Settings.FilmGrainIntensityMidtones = static_cast<float>(Noise.Midtones / GrainDeviation);
		Settings.bOverride_FilmGrainIntensityHighlights = true;
		Settings.FilmGrainIntensityHighlights = static_cast<float>(Noise.Highlights / GrainDeviation);
		Settings.bOverride_FilmGrainShadowsMax = true;
		Settings.FilmGrainShadowsMax = MiddleTonesFrom;
	}

	void StopDown(UCineCameraComponent& Camera, const double Aperture)
	{
		Camera.PostProcessSettings.CameraISO *= static_cast<float>(FMath::Square(Aperture / Camera.CurrentAperture));
		Camera.SetCurrentAperture(static_cast<float>(Aperture));
	}
}
