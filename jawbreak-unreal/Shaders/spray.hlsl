// Mist puffs and drops. UV0 = corner, UV1 = random, UV2 = drop flag and alpha
float2 p = UV0 - 0.5; float d = length(p) * 2.0;
float4 t = Texture2DSample(Foam, FoamSampler, p * 0.22 + UV1);
float bits = smoothstep(0.60, 0.86, Texture2DSample(Foam, FoamSampler, p * 0.5 + UV1.yx).b + (t.g - 0.5) * 0.5) * (1.0 - smoothstep(0.1, 0.95, d)) * 0.7;
float mist = smoothstep(0.10, 0.75, (1.0 - d) * 0.9 + (t.g - 0.5) * 1.1) * (1.0 - smoothstep(0.45, 1.0, d)) * 0.5;
return saturate(UV2.y * lerp(max(mist, bits), 1.0 - smoothstep(0.4, 1.0, d), UV2.x));
