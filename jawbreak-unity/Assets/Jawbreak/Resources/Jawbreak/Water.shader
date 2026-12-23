Shader "Jawbreak/Water"
{
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry" }
        Cull Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #include "UnityCG.cginc"
            #include "JawSky.cginc"
            float _T, _Dist, _Flow, _L;
            float4 _Me, _Shark[8], _Ring[6];
            float _SharkDir[8], _RingSize[6];

            struct appdata { float4 vertex : POSITION; float3 normal : NORMAL; float4 data : TEXCOORD0; };
            struct v2f { float4 pos : SV_POSITION; float3 p : TEXCOORD0; float3 n : TEXCOORD1; float4 d : TEXCOORD2; };

            v2f vert(appdata v)
            {
                v2f o; float3 w = mul(unity_ObjectToWorld, float4(v.vertex.xyz, 1.0)).xyz;
                o.pos = mul(UNITY_MATRIX_VP, float4(w, 1.0)); o.p = w.zyx; o.n = v.normal.zyx; o.d = v.data; return o;
            }

            float4 frag(v2f i) : SV_Target
            {
                // d: position on the face, foam, curl, height of the surfer's old track
                float3 vP = i.p, cam = _WorldSpaceCameraPos.zyx, sun = _JawSun.xyz;
                float u = i.d.x, s = max(u * _L, 0.0), away = length(vP - cam), wall = smoothstep(0.0, 0.4, u);
                float side = u < 0.0 ? vP.z : -s;
                float2 q = float2(vP.x + _Dist, side + _Flow);
                // ripples stretch into streaks as water is drawn up the face
                float squash = 0.3 * s + 2.8 * (1.0 - exp(-s / 4.0));
                float2 k = float2(q.x, (u < 0.0 ? vP.z : -squash) + _Flow);
                float4 r1 = tex2D(_JawRipple, k / float2(14.0, 42.0)), r2 = tex2D(_JawRipple, k / float2(6.0, 10.0) + 0.37);
                float4 r3 = tex2D(_JawRipple, (q + float2(_T * 0.4, 0.0)) / 2.0), r4 = tex2D(_JawRipple, float2(q.x + _T * 1.3, q.y) / 42.0);
                float2 g = (r1.xy - 0.5) * lerp(0.55, 0.85, wall) + (r2.xy - 0.5) * 0.55 + (r3.xy - 0.5) * 0.30 + (r4.xy - 0.5) * lerp(0.8, 0.35, wall);
                g *= 1.0 / (1.0 + away * 0.012);
                float3 N0 = normalize(i.n), B = normalize(cross(float3(1.0, 0.0, 0.0), N0)), E = normalize(cam - vP);
                float3 N = normalize(N0 - float3(g.x, 0.0, 0.0) - B * g.y);
                if (dot(N0, E) < 0.0) N = -N;
                float up = clamp(u, 0.0, 2.0), ne = saturate(dot(N, E)), hgt = r1.z * 0.5 + r2.z * 0.5;

                // light inside the water: deep and dark at the foot, thin and glowing at the lip
                float thin = smoothstep(0.35, 1.35, up);
                float3 body = lerp(float3(0.002, 0.030, 0.042), float3(0.003, 0.078, 0.090), smoothstep(-0.05, 0.75, up));
                body = lerp(body, float3(0.022, 0.25, 0.225), thin * (0.35 + 0.65 * hgt));
                float back = pow(saturate(dot(-E, sun) * 0.5 + 0.5), 4.0);
                body += float3(0.16, 0.50, 0.30) * back * thin * (0.35 + hgt) * 1.15;
                body *= 0.65 + 0.6 * hgt;

                float F = 0.02 + 0.98 * pow(1.0 - ne, 5.0);
                float3 R = reflect(-E, N);
                float opened = smoothstep(-0.35, 0.35, R.z + R.y * 0.35 + 0.25 * (1.0 - wall)); // rays that hit the wave again see water
                float3 Rs = float3(R.x, abs(R.y) * 0.9 + 0.02, R.z);
                float3 mirror = lerp(float3(0.006, 0.10, 0.11), JawSky(normalize(Rs)), opened);
                float3 col = lerp(body, mirror, clamp(F, 0.0, 0.9));
                float sp = max(dot(R, sun), 0.0);
                col += float3(1.0, 0.70, 0.40) * (pow(sp, 900.0) * 9.0 + pow(sp, 120.0) * 0.6) * opened;

                // foam: coverage decides how much of the pattern shows
                float f1 = tex2D(_JawFoam, q / float2(10.0, 14.0)).r, f2 = tex2D(_JawFoam, q / 6.0 + 0.5).r, patchy = tex2D(_JawFoam, k / float2(42.0, 70.0)).g, fine = tex2D(_JawFoam, q / 2.0).b;
                float ro = tex2D(_JawFoam, float2(q.x / 6.0, q.y / 42.0)).g * 0.65 + tex2D(_JawFoam, float2(q.x / 2.0 + 0.3, q.y / 14.0)).g * 0.35;
                float2 drift = float2(_T * 0.05, 0.0);
                float ca = min(tex2D(_JawFoam, q / float2(6.0, 14.0) + drift).r, tex2D(_JawFoam, q / float2(7.0, 10.0) - drift + 0.3).r);
                float cov = smoothstep(0.50, 0.80, patchy) * lerp(0.30, 0.46, wall);
                float tr = abs(u - i.d.w) * _L, age = max(-vP.x - 1.0, 0.0), behind = step(vP.x, -0.6); // the surfer's wake
                float w1 = tr / (0.28 + age * 0.10), w2 = (tr - 0.35 - age * 0.16) / 0.22;
                float wake = behind * exp(-w1 * w1) * exp(-age * 0.045) * step(-0.4, u) * _Me.w, edge = behind * exp(-w2 * w2) * exp(-age * 0.10) * _Me.w;
                cov = max(cov, max(wake * 0.95, edge * 0.6)); cov = max(cov, i.d.y * 1.25);
                float pat = f1 * 0.55 + f2 * 0.45 + (fine - 0.5) * 0.18, fall = smoothstep(1.05, 1.45, u);
                pat = lerp(pat, ro * 0.95 + (fine - 0.5) * 0.35 + f2 * 0.12, fall); // the falling lip is ropes of water
                float foam = smoothstep(1.02 - cov, 1.30 - cov, pat + 0.18 * cov);

                [unroll] for (int a = 0; a < 6; a++)
                {
                    float ag = _Ring[a].w, e = length(vP - _Ring[a].xyz) + (r2.x - 0.5) * 0.9, rd = _RingSize[a] * (1.0 + ag * 6.5), fade = saturate(1.0 - ag / 1.3) * step(0.0001, ag);
                    foam = max(foam, max(smoothstep(0.35 + ag * 0.9, 0.0, abs(e - rd)), smoothstep(max(rd, 0.001), 0.0, e) * 0.55) * fade * smoothstep(0.30, 0.62, pat));
                }
                float tubeIn = i.d.z * smoothstep(0.0, 0.3, u) * (1.0 - smoothstep(1.3, 1.6, u)); // light dancing in the barrel
                col *= 1.0 - 0.30 * i.d.z * (1.0 - smoothstep(0.6, 1.3, u));
                col += float3(0.10, 0.42, 0.34) * smoothstep(0.42, 0.80, ca) * tubeIn * 0.34;

                [unroll] for (int b = 0; b < 8; b++) // sharks below the surface
                {
                    float3 d = vP - _Shark[b].xyz; float sz = abs(_Shark[b].w), inside = step(dot(d, d), sz * sz * 22.0);
                    float x = d.x * _SharkDir[b] / sz + (r2.x - 0.5) * 0.25, l = length(d.yz) / sz + (r2.y - 0.5) * 0.2;
                    float w = x > 0.0 ? 0.92 * sqrt(max(0.0, 1.0 - x * x / 9.3)) : 0.92 * pow(max(0.0001, 1.0 + x / 2.9), 0.9) + 0.06;
                    float fin = step(x, 0.75) * max(0.0, 1.9 - abs(x + 0.25 + (0.9 - l) * 0.62) * 3.2);
                    float in1 = 1.0 - smoothstep(w - 0.22, w + 0.20, l), in2 = (1.0 - smoothstep(1.55, 1.85, l)) * smoothstep(0.45, 1.25, fin);
                    float tail = (1.0 - smoothstep(0.75, 1.0, l)) * (1.0 - smoothstep(0.1, 0.45, abs(x + 2.95 + l * 0.25)));
                    float m = max(max(in1, in2), tail) * step(-3.6, x) * inside;
                    col = lerp(col, float3(0.002, 0.009, 0.012), m * 0.82); foam *= 1.0 - m * 0.6;
                    float e = length(float2(d.x * 0.6, length(d.yz))) / sz;
                    foam = max(foam, step(_Shark[b].w, 0.0) * inside * (1.0 - smoothstep(0.0, 0.32, abs(e - 1.6 - 0.12 * sin(_T * 9.0)))) * (0.45 + pat) * 0.9);
                }
                float3 md = (vP - _Me.xyz) * float3(0.62, 1.0, 1.0);
                float sh = exp(-dot(md, md) * 0.8) * _Me.w; col *= 1.0 - 0.6 * sh;
                clip(u > 1.62 ? pat - (u - 1.62) * 1.9 + 0.02 : 1.0); // the falling lip tears apart

                float lum = 0.30 + 0.75 * max(dot(normalize(N + E * 0.2), sun), 0.0) + 0.35 * max(N.y, 0.0);
                float3 white = lerp(float3(0.30, 0.45, 0.50), float3(1.0, 0.90, 0.78), saturate(pat * 1.1 - 0.1 + fine * 0.25)) * lum;
                white = lerp(white, lerp(float3(0.05, 0.20, 0.22), float3(0.72, 0.78, 0.78), smoothstep(0.34, 0.74, pat)) * (0.55 + 0.45 * lum), fall);
                white += float3(0.55, 0.38, 0.20) * back * 0.45 * fall * smoothstep(0.4, 0.7, pat);
                col = lerp(col, white, saturate(foam) * (0.93 - 0.35 * sh));
                float3 dir = normalize(float3(-E.x, 0.012, -E.z));
                col = lerp(col, JawSky(dir) * 0.92, 1.0 - exp(-pow(away / 330.0, 1.6)));
                return float4(min(col, 12.0), 1.0);
            }
            ENDCG
        }
    }
}
