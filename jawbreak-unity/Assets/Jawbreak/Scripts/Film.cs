using UnityEngine;
using static Jawbreak.K;

namespace Jawbreak
{
    /// <summary>Final picture: glow, sun rays, water on the lens, speed blur and film colour.</summary>
    [RequireComponent(typeof(Camera))]
    public class Film : MonoBehaviour
    {
        public Material material; public Vector3 sun; public bool rays = true;
        [HideInInspector] public float wet, rush, flash, hurt, foam;
        Camera cam;
        void Awake() { cam = GetComponent<Camera>(); }

        void OnRenderImage(RenderTexture src, RenderTexture dst)
        {
            if (material == null) { Graphics.Blit(src, dst); return; }
            int w = Mathf.Max(2, src.width / 4), h = Mathf.Max(2, src.height / 4); var f = RenderTextureFormat.DefaultHDR;
            RenderTexture a = Get(w, h, f), b = Get(w, h, f), c = Get(Mathf.Max(2, w / 3), Mathf.Max(2, h / 3), f), d = Get(c.width, c.height, f), ray = Get(w, h, f);
            Graphics.Blit(src, a, material, 0);
            Blur(a, b); Graphics.Blit(a, c, material, 1); Blur(c, d); Blur(c, d);
            Vector3 s = cam.WorldToViewportPoint(cam.transform.position + sun * 1000f);
            float seen = s.z > 0f && rays ? Smooth(1.7f, .7f, Mathf.Max(Mathf.Abs(s.x * 2f - 1f), Mathf.Abs(s.y * 2f - 1f))) : 0f;
            material.SetVector("_SunAt", new Vector4(s.x, s.y, 0f, 0f));
            if (seen > 0f) Graphics.Blit(a, ray, material, 2);
            material.SetTexture("_Glow", a); material.SetTexture("_Wide", c); material.SetTexture("_Rays", ray);
            material.SetFloat("_RayAmount", seen * .26f); material.SetFloat("_Aspect", (float)src.width / src.height); material.SetFloat("_Time2", Time.time % 100f);
            material.SetFloat("_Wet", wet); material.SetFloat("_Rush", rush); material.SetFloat("_Flash", flash); material.SetFloat("_Hurt", hurt); material.SetFloat("_FoamEdge", foam);
            Graphics.Blit(src, dst, material, 3);
            RenderTexture.ReleaseTemporary(a); RenderTexture.ReleaseTemporary(b); RenderTexture.ReleaseTemporary(c); RenderTexture.ReleaseTemporary(d); RenderTexture.ReleaseTemporary(ray);
        }

        static RenderTexture Get(int w, int h, RenderTextureFormat f) { var t = RenderTexture.GetTemporary(w, h, 0, f); t.filterMode = FilterMode.Bilinear; t.wrapMode = TextureWrapMode.Clamp; return t; }
        void Blur(RenderTexture a, RenderTexture b)
        {
            material.SetVector("_Dir", new Vector4(1f / a.width, 0f, 0f, 0f)); Graphics.Blit(a, b, material, 1);
            material.SetVector("_Dir", new Vector4(0f, 1f / a.height, 0f, 0f)); Graphics.Blit(b, a, material, 1);
        }
    }
}
