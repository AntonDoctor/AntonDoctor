// Vectors here are (forward, up, side), the same order the game logic uses.
#ifndef JAW_SKY
#define JAW_SKY
float4 _JawSun;
sampler2D _JawFoam, _JawRipple;

float3 JawSky(float3 d)
{
    float h = max(d.y, 0.0), s = max(dot(d, _JawSun.xyz), 0.0);
    float m = pow(0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(_JawSun.xz)), 3.0);
    float3 c = lerp(float3(0.40, 0.40, 0.46), float3(0.98, 0.50, 0.22), m);
    c = lerp(c, float3(0.30, 0.40, 0.52), 1.0 - exp(-h * 5.5));
    c = lerp(c, float3(0.055, 0.14, 0.31), 1.0 - exp(-h * 1.9));
    return c + float3(1.0, 0.58, 0.25) * (pow(s, 9.0) * 0.20 + pow(s, 60.0) * 0.40 + pow(s, 420.0) * 1.6);
}
#endif
