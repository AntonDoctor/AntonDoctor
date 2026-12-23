using UnrealBuildTool;

public class JawbreakEditorTarget : TargetRules
{
	public JawbreakEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("Jawbreak");
	}
}
