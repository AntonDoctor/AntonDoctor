Shader "Jawbreak/Spray"
{
    Properties { _Drops ("Sunlit droplets", Float) = 0 }
    SubShader
    {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" "IgnoreProjector"="True" }
        Cull Off ZWrite Off Blend SrcAlpha OneMinusSrcAlpha
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            #include "JawSky.cginc"
            float _Drops;
            struct appdata { float4 vertex : POSITION; float4 color : COLOR; float4 uv : TEXCOORD0; }; // uv.zw is random per particle
            struct v2f { float4 pos : SV_POSITION; float4 color : COLOR; float4 uv : TEXCOORD0; };
            v2f vert(appdata v)
            {
                v2f o; float3 w = mul(unity_ObjectToWorld, float4(v.vertex.xyz, 1.0)).xyz, e = w - _WorldSpaceCameraPos;
                o.pos = UnityObjectToClipPos(v.vertex); o.uv = v.uv; o.color = v.color; o.color.a *= smoothstep(1.5, 5.0, length(e));
                float s = max(dot(normalize(e).zyx, _JawSun.xyz), 0.0);
                o.color.rgb *= lerp(float3(0.50, 0.60, 0.66), float3(1.5, 1.05, 0.70), s * s * s) * lerp(1.0, 2.1, _Drops);
                return o;
            }
            float4 frag(v2f i) : SV_Target
            {
                float2 p = i.uv.xy - 0.5; float d = length(p) * 2.0;
                float4 t = tex2D(_JawFoam, p * 0.22 + i.uv.zw);
                float bits = smoothstep(0.60, 0.86, tex2D(_JawFoam, p * 0.5 + i.uv.wz).b + (t.g - 0.5) * 0.5) * (1.0 - smoothstep(0.1, 0.95, d)) * 0.7;
                float mist = smoothstep(0.10, 0.75, (1.0 - d) * 0.9 + (t.g - 0.5) * 1.1) * (1.0 - smoothstep(0.45, 1.0, d)) * 0.5;
                float a = i.color.a * lerp(max(mist, bits), 1.0 - smoothstep(0.4, 1.0, d), _Drops);
                return float4(i.color.rgb, a);
            }
            ENDCG
        }
    }
}
