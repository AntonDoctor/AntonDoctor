// Water surface. Runs inside a Custom node: the names below are its inputs and extra outputs.
// UV0 = place on the face, foam   UV1 = curl, surfer's old track   UV2 = forward, side   UV3 = up (metres)
float3 vP = float3(UV2.x, UV3.x, UV2.y);
float u = UV0.x, curl = UV1.x, s = max(u * L, 0.0), away = length(vP - CamP), wall = smoothstep(0.0, 0.4, u);
float side = u < 0.0 ? vP.z : -s;
float2 q = float2(vP.x + Dist, side + Flow);
float squash = 0.3 * s + 2.8 * (1.0 - exp(-s / 4.0)); // ripples stretch into streaks as water is drawn up the face
float2 k = float2(q.x, (u < 0.0 ? vP.z : -squash) + Flow);
float4 r1 = Texture2DSample(Ripple, RippleSampler, k / float2(14.0, 42.0)), r2 = Texture2DSample(Ripple, RippleSampler, k / float2(6.0, 10.0) + 0.37);
float4 r3 = Texture2DSample(Ripple, RippleSampler, (q + float2(T * 0.4, 0.0)) / 2.0), r4 = Texture2DSample(Ripple, RippleSampler, float2(q.x + T * 1.3, q.y) / 42.0);
float2 g = (r1.xy - 0.5) * lerp(0.55, 0.85, wall) + (r2.xy - 0.5) * 0.55 + (r3.xy - 0.5) * 0.30 + (r4.xy - 0.5) * lerp(0.8, 0.35, wall);
g *= 1.0 / (1.0 + away * 0.012);
float up = clamp(u, 0.0, 2.0), hgt = r1.z * 0.5 + r2.z * 0.5, thin = smoothstep(0.35, 1.35, up);

// colour inside the water: deep and dark at the foot, thin and glowing at the lip
float3 body = lerp(float3(0.003, 0.030, 0.042), float3(0.004, 0.075, 0.088), smoothstep(-0.05, 0.75, up));
body = lerp(body, float3(0.020, 0.21, 0.19), thin * (0.35 + 0.65 * hgt)) * (0.65 + 0.6 * hgt);

// foam: coverage decides how much of the pattern shows
float f1 = Texture2DSample(Foam, FoamSampler, q / float2(10.0, 14.0)).r, f2 = Texture2DSample(Foam, FoamSampler, q / 6.0 + 0.5).r;
float patchy = Texture2DSample(Foam, FoamSampler, k / float2(42.0, 70.0)).g, fine = Texture2DSample(Foam, FoamSampler, q / 2.0).b;
float ropes = Texture2DSample(Foam, FoamSampler, float2(q.x / 6.0, q.y / 42.0)).g * 0.65 + Texture2DSample(Foam, FoamSampler, float2(q.x / 2.0 + 0.3, q.y / 14.0)).g * 0.35;
float2 drift = float2(T * 0.05, 0.0);
float caustic = min(Texture2DSample(Foam, FoamSampler, q / float2(6.0, 14.0) + drift).r, Texture2DSample(Foam, FoamSampler, q / float2(7.0, 10.0) - drift + 0.3).r);
float cov = smoothstep(0.50, 0.80, patchy) * lerp(0.30, 0.46, wall);
float tr = abs(u - UV1.y) * L, age = max(-vP.x - 1.0, 0.0), behind = step(vP.x, -0.6) * step(-0.4, u); // the surfer's wake
float w1 = tr / (0.28 + age * 0.10), w2 = (tr - 0.35 - age * 0.16) / 0.22;
cov = max(cov, max(exp(-w1 * w1) * exp(-age * 0.045) * 0.95, exp(-w2 * w2) * exp(-age * 0.10) * 0.6) * behind * Touch);
cov = max(cov, UV0.y * 1.25);
float pat = f1 * 0.55 + f2 * 0.45 + (fine - 0.5) * 0.18, fall = smoothstep(1.05, 1.45, u);
pat = lerp(pat, ropes * 0.95 + (fine - 0.5) * 0.35 + f2 * 0.12, fall); // the falling lip is ropes of water
float foam = smoothstep(1.02 - cov, 1.30 - cov, pat + 0.18 * cov);

float3 ringP[4] = { RP0, RP1, RP2, RP3 }; float ringT[4] = { RT0, RT1, RT2, RT3 }; float ringS[4] = { RS0, RS1, RS2, RS3 };
for (int a = 0; a < 4; a++) // splash rings
{
	float ag = ringT[a], e = length(vP - ringP[a]) + (r2.x - 0.5) * 0.9, rd = ringS[a] * (1.0 + ag * 6.5), fade = saturate(1.0 - ag / 1.3) * step(0.0001, ag);
	foam = max(foam, max(smoothstep(0.35 + ag * 0.9, 0.0, abs(e - rd)), smoothstep(max(rd, 0.001), 0.0, e) * 0.55) * fade * smoothstep(0.30, 0.62, pat));
}
float3 sharkP[8] = { SP0, SP1, SP2, SP3, SP4, SP5, SP6, SP7 }; float sharkS[8] = { SS0, SS1, SS2, SS3, SS4, SS5, SS6, SS7 }; float sharkD[8] = { SD0, SD1, SD2, SD3, SD4, SD5, SD6, SD7 };
float shadow = 0.0;
for (int b = 0; b < 8; b++) // dark shapes of sharks below the surface; a negative size means it is about to breach
{
	float3 d = vP - sharkP[b]; float sz = max(abs(sharkS[b]), 0.001), inside = step(dot(d, d), sz * sz * 22.0);
	float x = d.x * sharkD[b] / sz + (r2.x - 0.5) * 0.25, l = length(d.yz) / sz + (r2.y - 0.5) * 0.2;
	float w = x > 0.0 ? 0.92 * sqrt(max(0.0, 1.0 - x * x / 9.3)) : 0.92 * pow(max(0.0001, 1.0 + x / 2.9), 0.9) + 0.06;
	float fin = step(x, 0.75) * max(0.0, 1.9 - abs(x + 0.25 + (0.9 - l) * 0.62) * 3.2);
	float trunk = 1.0 - smoothstep(w - 0.22, w + 0.20, l), wing = (1.0 - smoothstep(1.55, 1.85, l)) * smoothstep(0.45, 1.25, fin);
	float tail = (1.0 - smoothstep(0.75, 1.0, l)) * (1.0 - smoothstep(0.1, 0.45, abs(x + 2.95 + l * 0.25)));
	float m = max(max(trunk, wing), tail) * step(-3.6, x) * inside;
	shadow = max(shadow, m); foam *= 1.0 - m * 0.6;
	float ringD = length(float2(d.x * 0.6, length(d.yz))) / sz;
	foam = max(foam, step(sharkS[b], 0.0) * inside * (1.0 - smoothstep(0.0, 0.32, abs(ringD - 1.6 - 0.12 * sin(T * 9.0)))) * (0.45 + pat) * 0.9);
}
foam = saturate(foam); body *= 1.0 - shadow * 0.9;
float3 white = lerp(float3(0.34, 0.48, 0.53), float3(0.90, 0.92, 0.92), saturate(pat * 1.1 - 0.1 + fine * 0.25));
white = lerp(white, lerp(float3(0.08, 0.27, 0.28), float3(0.78, 0.84, 0.85), smoothstep(0.34, 0.74, pat)), fall);

float tubeIn = curl * smoothstep(0.0, 0.3, u) * (1.0 - smoothstep(1.3, 1.6, u)); // light dancing in the barrel
Glow = (float3(0.02, 0.16, 0.13) * thin * (0.3 + hgt) + float3(0.05, 0.22, 0.18) * smoothstep(0.42, 0.80, caustic) * tubeIn) * (1.0 - foam) * (1.0 - shadow);
Scatter = lerp(lerp(float3(0.01, 0.10, 0.10), float3(0.12, 0.62, 0.46), thin), float3(0.55, 0.70, 0.68), foam) * (1.0 - shadow);
Depth = lerp(lerp(0.95, 0.25, thin), 0.6, foam); // lower lets more sun through
Rough = lerp(lerp(0.045, 0.22, saturate(away / 400.0)), 0.75, foam);
Shine = lerp(0.255, 0.4, foam);
float bump = foam * 0.8;
Bend = normalize(float3(-g.x - (f2 - 0.5) * bump, -g.y - (f1 - 0.5) * bump, 1.0));
Keep = u > 1.62 ? saturate((pat - (u - 1.62) * 1.9 + 0.02) * 8.0 + 0.5) : 1.0; // the falling lip tears apart
return lerp(body, white, foam * 0.95);
