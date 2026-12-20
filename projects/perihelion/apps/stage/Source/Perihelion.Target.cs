using UnrealBuildTool;

/// <summary>The standalone game: the stage as it runs for a show, without the editor.</summary>
public class PerihelionTarget : TargetRules
{
	public PerihelionTarget(TargetInfo Target) : base(Target)
	{
		DefaultBuildSettings = BuildSettingsVersion.V8;
		ExtraModuleNames.Add("Perihelion");
		IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_9;
		Type = TargetType.Game;
	}
}
