using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace Jawbreak.EditorTools
{
    /// <summary>Prepares a fresh project the first time it opens, and adds a Jawbreak menu.</summary>
    [InitializeOnLoad]
    public static class JawbreakSetup
    {
        const string ScenePath = "Assets/Jawbreak/Jawbreak.unity";

        static JawbreakSetup() { EditorApplication.delayCall += Prepare; }

        static void Prepare()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode) return;
            if (PlayerSettings.colorSpace != ColorSpace.Linear) PlayerSettings.colorSpace = ColorSpace.Linear;
            if (File.Exists(ScenePath)) return;
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
            PlayerSettings.productName = "Jawbreak";
            Debug.Log("Jawbreak is ready. Press Play.");
        }

        [MenuItem("Jawbreak/Open and play")]
        static void Play() { EditorSceneManager.OpenScene(ScenePath); EditorApplication.isPlaying = true; }

        [MenuItem("Jawbreak/Build for this computer")]
        static void BuildHere()
        {
            BuildTarget t = Application.platform == RuntimePlatform.OSXEditor ? BuildTarget.StandaloneOSX : Application.platform == RuntimePlatform.LinuxEditor ? BuildTarget.StandaloneLinux64 : BuildTarget.StandaloneWindows64;
            Build(t, t == BuildTarget.StandaloneOSX ? "Builds/Jawbreak.app" : t == BuildTarget.StandaloneLinux64 ? "Builds/Linux/Jawbreak.x86_64" : "Builds/Windows/Jawbreak.exe");
        }

        [MenuItem("Jawbreak/Build for the web")]
        static void BuildWeb() { Build(BuildTarget.WebGL, "Builds/Web"); }

        static void Build(BuildTarget target, string path)
        {
            var report = BuildPipeline.BuildPlayer(new[] { ScenePath }, path, target, BuildOptions.None);
            if (report.summary.result == UnityEditor.Build.Reporting.BuildResult.Succeeded) EditorUtility.RevealInFinder(path);
        }
    }
}
