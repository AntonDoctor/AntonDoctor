// Sharks, surfer, board and gulls: vertex colours are the paint, lit by Unity's standard model.
Shader "Jawbreak/Skin"
{
    Properties
    {
        _MainTex ("Detail", 2D) = "white" {}
        _Smooth ("Smoothness", Range(0,1)) = 0.5
        _Swim ("Swim phase", Float) = 0
        _SwimAmount ("Swim amount", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        Cull Off
        CGPROGRAM
        #pragma surface surf Standard fullforwardshadows vertex:vert addshadow
        #pragma target 3.0
        sampler2D _MainTex;
        half _Smooth; float _Swim, _SwimAmount;
        struct Input { float2 uv_MainTex; float4 color : COLOR; float facing : VFACE; };

        void vert(inout appdata_full v)
        {
            float b = max(0.0, 1.1 - v.vertex.z);
            v.vertex.x += sin(_Swim + v.vertex.z * 1.15) * b * b * 0.045 * _SwimAmount;
            v.tangent = float4(normalize(cross(v.normal, float3(0.31, 0.17, 0.93)) + 1e-4), 1.0);
        }
        void surf(Input i, inout SurfaceOutputStandard o)
        {
            o.Albedo = i.color.rgb * tex2D(_MainTex, i.uv_MainTex).rgb;
            o.Smoothness = _Smooth; o.Metallic = 0;
            o.Normal = float3(0, 0, i.facing > 0 ? 1 : -1);
        }
        ENDCG
    }
    FallBack "Diffuse"
}
