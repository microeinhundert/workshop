#include "Image/CameraLens.h"

#include "CineCameraComponent.h"

#include "ViewExposure.h"

namespace Perihelion::CameraLens
{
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

	void StopDown(UCineCameraComponent& Camera, const double Aperture)
	{
		Camera.PostProcessSettings.CameraISO *= static_cast<float>(FMath::Square(Aperture / Camera.CurrentAperture));
		Camera.SetCurrentAperture(static_cast<float>(Aperture));
	}
}
