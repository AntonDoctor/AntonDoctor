Shader "Jawbreak/Sky"
{
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            #include "JawSky.cginc"
            struct v2f { float4 pos : SV_POSITION; float3 d : TEXCOORD0; };
            v2f vert(float4 v : POSITION) { v2f o; o.pos = UnityObjectToClipPos(v); o.d = v.zyx; return o; }

            float Dens(float2 p) { return tex2D(_JawFoam, p * 0.11).g * 0.62 + tex2D(_JawFoam, p * 0.37 + 0.2).g * 0.26 + tex2D(_JawFoam, p * 1.3).g * 0.12; }

            float4 frag(v2f i) : SV_Target
            {
                float3 n = normalize(i.d), c = JawSky(n);
                float up = max(n.y, 0.0);
                float2 p = n.xz / (up + 0.10) * float2(0.42, 0.85) + float2(_Time.y * 0.004, 3.1);
                float k = Dens(p), cv = smoothstep(0.50, 0.66, k) * smoothstep(0.015, 0.10, n.y);
                float2 l = normalize(_JawSun.xz) * 0.16;
                float shade = saturate((k - Dens(p + l)) * 5.0 + 0.5);
                float s = pow(max(dot(n, _JawSun.xyz), 0.0), 5.0);
                float3 dark = lerp(float3(0.17, 0.20, 0.28), float3(0.44, 0.28, 0.22), s), bright = lerp(float3(0.80, 0.66, 0.58), float3(1.9, 1.2, 0.68), s);
                float3 cl = lerp(dark, bright, saturate(shade * (1.0 - 0.55 * smoothstep(0.60, 0.80, k)) + 0.25 * s));
                cl = lerp(c, cl, smoothstep(0.0, 0.22, n.y) * 0.75 + 0.2);
                c = lerp(c, cl, cv * 0.85);
                float wisp = smoothstep(0.45, 0.75, tex2D(_JawFoam, p * float2(0.05, 0.35) + 0.6).g) * smoothstep(0.1, 0.35, n.y);
                c += float3(0.16, 0.13, 0.12) * wisp * (1.0 - cv);
                c += float3(1.0, 0.74, 0.42) * 14.0 * smoothstep(0.99955, 0.99975, dot(n, _JawSun.xyz)) * (1.0 - cv * 0.8);
                return float4(c, 1.0);
            }
            ENDCG
        }
    }
}
