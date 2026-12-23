// Water drops on the lens: how far each pixel's view is bent. V = 0..1 across the picture
float2 mid = V - float2(0.47, 0.54), sum = float2(0.0, 0.0);
for (int i = 0; i < 2; i++)
{
	float n = i == 0 ? 6.0 : 13.0, slide = i == 0 ? 0.10 : 0.05, amount = i == 0 ? 0.34 : 0.20;
	float2 g = (float2(V.x * Aspect, V.y) + float(i) * 4.7) * n; g.y -= T * slide * (0.4 + frac(sin(floor(g.x) * 91.7) * 437.5));
	float2 id = floor(g), p = frac(g) - 0.5, h = frac(sin(float2(dot(id, float2(127.1, 311.7)), dot(id, float2(269.5, 183.3)))) * 43758.5);
	float big = frac(h.x * 7.13 + h.y * 3.7), r = 0.07 + 0.17 * big; p -= (h - 0.5) * 0.5;
	float on = smoothstep(1.0 - Wet * 0.55, 1.08 - Wet * 0.55, frac(h.x * 5.31 + h.y * 9.17));
	sum += p * (1.0 - smoothstep(r * 0.55, r, length(p * float2(1.0, 0.82)))) * on * amount;
}
return sum * smoothstep(0.12, 0.42, length(mid)) * step(0.01, Wet);
