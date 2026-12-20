#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "ShaderCore.h"

namespace Perihelion
{
	/** The virtual folder a material's custom expression includes the stage's HLSL from, as `/Project/Perihelion/<file>.ush`. */
	constexpr const TCHAR* ShaderDirectory = TEXT("/Project/Perihelion");

	/** The runtime module: maps the project's `Shaders/` folder to the virtual shader folder, so the materials can include the stage's HLSL. */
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
