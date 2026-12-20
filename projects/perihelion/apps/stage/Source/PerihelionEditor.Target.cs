using UnrealBuildTool;

/// <summary>The editor with the project's modules: it runs the Generator, the Automation tests and the game in `-game` mode.</summary>
public class PerihelionEditorTarget : TargetRules
{
	public PerihelionEditorTarget(TargetInfo Target) : base(Target)
	{
		DefaultBuildSettings = BuildSettingsVersion.V8;
		ExtraModuleNames.AddRange(new string[] { "Perihelion", "PerihelionEditor" });
		IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_9;
		Type = TargetType.Editor;
	}
}
