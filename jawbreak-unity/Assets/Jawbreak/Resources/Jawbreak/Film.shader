Shader "Jawbreak/Film"
{
    Properties { _MainTex ("Picture", 2D) = "black" {} }
    CGINCLUDE
    #include "UnityCG.cginc"
    sampler2D _MainTex, _Glow, _Wide, _Rays;
    float4 _MainTex_TexelSize, _Dir, _SunAt;
    float _RayAmount, _Aspect, _Time2, _Wet, _Rush, _Flash, _Hurt, _FoamEdge;

    float Hash(float2 p) { p = frac(p * float2(123.34, 345.45)); p += dot(p, p + 34.345); return frac(p.x * p.y); }

    float4 Bright(v2f_img i) : SV_Target
    {
        float2 px = _MainTex_TexelSize.xy; float3 c = 0;
        c += min(tex2D(_MainTex, i.uv + px * float2(-1, -1)).rgb, 6.0); c += min(tex2D(_MainTex, i.uv + px * float2(1, -1)).rgb, 6.0);
        c += min(tex2D(_MainTex, i.uv + px * float2(-1, 1)).rgb, 6.0); c += min(tex2D(_MainTex, i.uv + px * float2(1, 1)).rgb, 6.0);
        c *= 0.25; return float4(c * smoothstep(0.75, 1.7, max(c.r, max(c.g, c.b))), 1.0);
    }

    float4 Blur(v2f_img i) : SV_Target
    {
        float2 p = _Dir.xy; float3 c = tex2D(_MainTex, i.uv).rgb * 0.196;
        c += (tex2D(_MainTex, i.uv + p * 1.41).rgb + tex2D(_MainTex, i.uv - p * 1.41).rgb) * 0.297;
        c += (tex2D(_MainTex, i.uv + p * 3.29).rgb + tex2D(_MainTex, i.uv - p * 3.29).rgb) * 0.094;
        c += (tex2D(_MainTex, i.uv + p * 5.20).rgb + tex2D(_MainTex, i.uv - p * 5.20).rgb) * 0.011;
        return float4(c, 1.0);
    }

    float4 RayPass(v2f_img i) : SV_Target
    {
        float2 d = (_SunAt.xy - i.uv) / 26.0, p = i.uv + d * Hash(i.uv * 713.0); float3 c = 0; float w = 1.0;
        [unroll] for (int k = 0; k < 24; k++) { c += tex2Dlod(_MainTex, float4(p, 0, 0)).rgb * w; p += d; w *= 0.95; }
        return float4(c / 24.0, 1.0);
    }

    float2 Lens(float2 u, float n, float slide) // water drops on the glass bend the picture behind them
    {
        float2 g = u * n; g.y += _Time2 * slide * (0.4 + Hash(float2(floor(g.x), 3.0)));
        float2 id = floor(g), p = frac(g) - 0.5; float w = Hash(id + 5.1);
        p -= (float2(Hash(id), Hash(id + 17.3)) - 0.5) * 0.5;
        float r = 0.07 + 0.17 * w, on = smoothstep(1.0 - _Wet * 0.55, 1.08 - _Wet * 0.55, Hash(id + 9.7));
        return p * (1.0 - smoothstep(r * 0.55, r, length(p * float2(1.0, 0.82)))) * on;
    }

    float3 Aces(float3 x) { return saturate((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)); }
    float3 Pic(float2 uv) { return min(tex2Dlod(_MainTex, float4(uv, 0, 0)).rgb, 20.0); }

    float4 Final(v2f_img i) : SV_Target
    {
        float2 v = i.uv, mid = v - float2(0.47, 0.46), u = float2(v.x * _Aspect, v.y);
        float2 o = (Lens(u, 6.0, 0.10) * 0.34 + Lens(u + 4.7, 13.0, 0.05) * 0.20) * smoothstep(0.12, 0.42, length(mid)) * step(0.01, _Wet);
        float2 w = v - o; float edge = smoothstep(0.16, 0.75, length(mid)), sp = (_Rush * 0.065 + _Flash * 0.05) * edge, j = Hash(v * 713.0 + frac(_Time2));
        float3 blurred = 0; [unroll] for (int k = 0; k < 9; k++) blurred += min(Pic(w - mid * sp * (float(k) + j) / 9.0), 4.0);
        float2 fr = mid * 0.0022 * edge; float3 crisp = float3(Pic(w - fr).r, Pic(w).g, Pic(w + fr).b);
        float3 c = sp > 0.002 ? blurred / 9.0 : crisp;
        c += float3(0.9, 0.95, 1.0) * dot(o, float2(-0.3, 1.0)) * 2.2; c *= 1.0 + _Flash * 0.16;
        float2 g = v; // with anti-aliasing on, Direct3D can hand over the picture upside down compared with the other textures
        #if UNITY_UV_STARTS_AT_TOP
        if (_MainTex_TexelSize.y < 0.0) g.y = 1.0 - g.y;
        #endif
        c += tex2D(_Glow, g).rgb * 0.14 + tex2D(_Wide, g).rgb * 0.13 + tex2D(_Rays, g).rgb * _RayAmount * float3(1.0, 0.8, 0.58);
        float2 q = (v - 0.5) * float2(min(_Aspect, 1.6), 1.0); c *= 1.0 - dot(q, q) * 0.42;
        c = pow(Aces(max(c, 0.0) * 0.98), 1.0 / 2.2);
        c = lerp(c, c * c * (3.0 - 2.0 * c), 0.22);
        float lu = dot(c, float3(0.3, 0.59, 0.11)); c = lerp(float3(lu, lu, lu), c, 1.10) + float3(-0.012, 0.004, 0.014) * (1.0 - lu) + float3(0.014, 0.004, -0.014) * lu;
        float rim = smoothstep(0.25, 0.95, length(q)); c = lerp(c, float3(0.95, 1.0, 0.98), saturate(_FoamEdge) * rim * 0.8); c = lerp(c, float3(0.76, 0.05, 0.05), saturate(_Hurt) * smoothstep(0.15, 0.9, length(q)) * 0.9);
        c += (Hash(v * 917.0 + frac(_Time2) * 31.0) - 0.5) * 0.022;
        c = saturate(c);
        #ifndef UNITY_COLORSPACE_GAMMA
        c = pow(c, 2.2);
        #endif
        return float4(c, 1.0);
    }
    ENDCG
    SubShader
    {
        Cull Off ZWrite Off ZTest Always
        Pass
        {
            CGPROGRAM
            #pragma vertex vert_img
            #pragma fragment Bright
            #pragma target 3.0
            ENDCG
        }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert_img
            #pragma fragment Blur
            #pragma target 3.0
            ENDCG
        }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert_img
            #pragma fragment RayPass
            #pragma target 3.0
            ENDCG
        }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert_img
            #pragma fragment Final
            #pragma target 3.5
            ENDCG
        }
    }
}
