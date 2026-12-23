// Thin sheet of water off the rail. UV0 = along, up   UV1 = age, strength
float2 c = UV0;
float a = Texture2DSample(Foam, FoamSampler, float2(c.x * 0.11, c.y * 0.16 + c.x * 0.05)).g, b = Texture2DSample(Foam, FoamSampler, float2(c.x * 0.42, c.y * 0.55)).r, f = Texture2DSample(Foam, FoamSampler, float2(c.x * 0.9, c.y * 1.3)).b;
float tear = a * 0.5 + b * 0.35 + f * 0.25, need = 0.25 + c.y * 0.22 + UV1.x * 0.52;
Tint = lerp(float3(0.16, 0.42, 0.42), float3(0.88, 0.93, 0.94), smoothstep(0.40, 0.68, tear + c.y * 0.2));
return saturate(smoothstep(need, need + 0.16, tear) * UV1.y * (1.0 - smoothstep(0.75, 1.0, c.y)) * smoothstep(0.0, 0.16, c.y + (b - 0.4) * 0.2) * 0.92);
