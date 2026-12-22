#include "Misc/CoreDelegates.h"
#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "ShaderCore.h"

#include "ShaderDirectory.h"
#include "Stage/RemoteControlGuard.h"

namespace Perihelion
{
	/**
	 * The runtime module: the materials' way to the stage's HLSL, and the guard of Remote Control.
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
		virtual void StartupModule() override
		{
			AddShaderSourceDirectoryMapping(ShaderDirectory, FPaths::Combine(FPaths::ProjectDir(), TEXT("Shaders")));
			FCoreDelegates::GetOnPostEngineInit().AddStatic(&RemoteControlGuard::Start);
		}

		/**
		 * Takes the guard off Remote Control.
		 */
		virtual void ShutdownModule() override
		{
			RemoteControlGuard::Stop();
		}
	};
}

IMPLEMENT_PRIMARY_GAME_MODULE(Perihelion::FPerihelionModule, Perihelion, "Perihelion");
