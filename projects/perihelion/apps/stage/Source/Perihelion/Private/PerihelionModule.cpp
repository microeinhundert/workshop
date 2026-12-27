#include "HAL/PlatformTime.h"
#include "Misc/CoreDelegates.h"
#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "ShaderCore.h"

#include "Reporting/StartTimeline.h"
#include "ShaderDirectory.h"
#include "Stage/RemoteControlGuard.h"

namespace
{
	using namespace Perihelion;

	/**
	 * The runtime module: the materials' way to the stage's HLSL, the guard of Remote Control and the first moment of
	 * the start the stage sees.
	 */
	class FPerihelionModule : public FDefaultGameModuleImpl
	{
	public:
		/**
		 * Maps the project's `Shaders/` folder to the virtual shader folder, so the materials can include the stage's
		 * HLSL, and has Remote Control guarded once every module has loaded. The mapping has to exist before the shader
		 * system starts, so the module loads in the `PostConfigInit` phase (`Perihelion.uproject`), before Remote
		 * Control's web module.
		 */
		void StartupModule() override
		{
			FStartTimeline::OfThisProcess().Note(EStartMoment::Configured, FPlatformTime::Seconds());
			AddShaderSourceDirectoryMapping(ShaderDirectory, FPaths::Combine(FPaths::ProjectDir(), TEXT("Shaders")));
			FCoreDelegates::GetOnPostEngineInit().AddStatic(&RemoteControlGuard::Start);
		}

		/**
		 * Takes the guard off Remote Control.
		 */
		void ShutdownModule() override
		{
			RemoteControlGuard::Stop();
		}
	};
}

IMPLEMENT_PRIMARY_GAME_MODULE(FPerihelionModule, Perihelion, "Perihelion");
