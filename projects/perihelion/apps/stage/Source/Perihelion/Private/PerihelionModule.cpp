#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "ShaderCore.h"

#include "ShaderDirectory.h"

namespace Perihelion
{
	/**
	 * The runtime module: maps the project's `Shaders/` folder to the virtual shader folder, so the materials can include the stage's HLSL. The mapping has to exist before the shader system
	 * starts, so the module loads in the `PostConfigInit` phase (`Perihelion.uproject`).
	 */
	class FPerihelionModule : public FDefaultGameModuleImpl
	{
	public:
		virtual void StartupModule() override
		{
			AddShaderSourceDirectoryMapping(ShaderDirectory, FPaths::Combine(FPaths::ProjectDir(), TEXT("Shaders")));
		}
	};
}

IMPLEMENT_PRIMARY_GAME_MODULE(Perihelion::FPerihelionModule, Perihelion, "Perihelion");
