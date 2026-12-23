Shader "Jawbreak/Sheet"
{
    SubShader
    {
        Tags { "Queue"="Transparent-1" "RenderType"="Transparent" "IgnoreProjector"="True" }
        Cull Off ZWrite Off Blend SrcAlpha OneMinusSrcAlpha
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            #include "JawSky.cginc"
            struct appdata { float4 vertex : POSITION; float4 d : TEXCOORD0; }; // along, up, age, strength
            struct v2f { float4 pos : SV_POSITION; float4 d : TEXCOORD0; float3 e : TEXCOORD1; };
            v2f vert(appdata v) { v2f o; o.pos = UnityObjectToClipPos(v.vertex); o.d = v.d; o.e = mul(unity_ObjectToWorld, float4(v.vertex.xyz, 1.0)).xyz - _WorldSpaceCameraPos; return o; }
            float4 frag(v2f i) : SV_Target
            {
                float4 c = i.d;
                float a = tex2D(_JawFoam, float2(c.x * 0.11, c.y * 0.16 + c.x * 0.05)).g, b = tex2D(_JawFoam, float2(c.x * 0.42, c.y * 0.55)).r, f = tex2D(_JawFoam, float2(c.x * 0.9, c.y * 1.3)).b;
                float tear = a * 0.5 + b * 0.35 + f * 0.25, need = 0.25 + c.y * 0.22 + c.z * 0.52;
                float al = smoothstep(need, need + 0.16, tear) * c.w * (1.0 - smoothstep(0.75, 1.0, c.y)) * smoothstep(0.0, 0.16, c.y + (b - 0.4) * 0.2) * smoothstep(2.5, 8.0, length(i.e));
                float s = max(dot(normalize(i.e).zyx, _JawSun.xyz), 0.0);
                float3 col = lerp(float3(0.10, 0.36, 0.36), float3(0.82, 0.88, 0.88), smoothstep(0.40, 0.68, tear + c.y * 0.2)) * lerp(float3(0.75, 0.82, 0.88), float3(2.1, 1.5, 0.95), s * s * s);
                return float4(col, al * 0.92);
            }
            ENDCG
        }
    }
}
