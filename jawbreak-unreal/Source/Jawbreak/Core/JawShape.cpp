#include "JawShape.h"

namespace jaw
{
	// ---------- noise and curves ----------
	static const std::vector<float>& gradients()
	{
		static const std::vector<float> table = [] {
			std::mt19937 r(7); std::uniform_real_distribution<float> d(0.f, Tau); std::vector<float> g(64 * 64 * 2);
			for (size_t i = 0; i < g.size(); i += 2) { const float a = d(r); g[i] = std::cos(a); g[i + 1] = std::sin(a); }
			return g; }();
		return table;
	}

	float noise(float x, float y, int n)
	{
		const std::vector<float>& g = gradients(); const int xi = static_cast<int>(std::floor(x)), yi = static_cast<int>(std::floor(y));
		const float fx = x - static_cast<float>(xi), fy = y - static_cast<float>(yi);
		const auto corner = [&](int a, int b) { const int k = ((((yi + b) % n) + n) % n * 64 + (((xi + a) % n) + n) % n) * 2; return g[static_cast<size_t>(k)] * (fx - static_cast<float>(a)) + g[static_cast<size_t>(k) + 1] * (fy - static_cast<float>(b)); };
		const auto ease = [](float f) { return f * f * f * (f * (f * 6.f - 15.f) + 10.f); };
		return mix(mix(corner(0, 0), corner(1, 0), ease(fx)), mix(corner(0, 1), corner(1, 1), ease(fx)), ease(fy));
	}
	float noiseOn(const V3& p, float f) { return noise(p.x * f + 20.f, (p.y + std::fabs(p.z) * .7f) * f + 20.f, 64); }

	float curve(const std::vector<float>& k, float x)
	{
		const size_t n = k.size() / 2; size_t i = 1; while (i < n - 1 && x > k[i * 2]) i++;
		const size_t a = i - 1, o = i >= 2 ? i - 2 : 0, e = std::min(i + 1, n - 1);
		const float ax = k[a * 2], ay = k[a * 2 + 1], bx = k[i * 2], by = k[i * 2 + 1], w = bx - ax, t = clampf((x - ax) / w, 0.f, 1.f);
		const float ta = (by - k[o * 2 + 1]) / std::max(.001f, bx - k[o * 2]) * w, tb = (k[e * 2 + 1] - ay) / std::max(.001f, k[e * 2] - ax) * w, t2 = t * t, t3 = t2 * t;
		return (2.f * t3 - 3.f * t2 + 1.f) * ay + (t3 - 2.f * t2 + t) * ta + (3.f * t2 - 2.f * t3) * by + (t3 - t2) * tb;
	}

	// ---------- shape ----------
	Shape Shape::loft(int nu, int nv, bool closed, const At& at, const Paint& paint)
	{
		Shape s; const int m = closed ? nv : nv + 1;
		for (int i = 0; i <= nu; i++) for (int j = 0; j < m; j++)
		{
			const float u = static_cast<float>(i) / static_cast<float>(nu); const V3 p = at(u, static_cast<float>(j) / static_cast<float>(nv));
			s.P.push_back(p); s.C.push_back(paint ? paint(p, u) : V3(1.f, 1.f, 1.f)); s.T.push_back(p.x * .33f + .5f); s.T.push_back(std::fabs(p.z) * .3f + p.y * .3f);
		}
		for (int i = 0; i < nu; i++) for (int j = 0; j < nv; j++)
		{
			const int a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m;
			for (int k : { a, c, b, b, c, d }) s.I.push_back(k);
		}
		if (closed)
		{
			float volume = 0.f; const auto pt = [&](size_t k) { return s.P[static_cast<size_t>(s.I[k])]; };
			for (size_t i = 0; i < s.I.size(); i += 3) volume += dot(pt(i), cross(pt(i + 1), pt(i + 2)));
			if (volume < 0.f) for (size_t i = 0; i < s.I.size(); i += 3) std::swap(s.I[i + 1], s.I[i + 2]);
		}
		s.smoothNormals(); return s;
	}

	void Shape::smoothNormals()
	{
		N.assign(P.size(), V3());
		for (size_t i = 0; i < I.size(); i += 3)
		{
			const size_t a = static_cast<size_t>(I[i]), b = static_cast<size_t>(I[i + 1]), c = static_cast<size_t>(I[i + 2]);
			const V3 f = cross(P[b] - P[a], P[c] - P[a]); N[a] += f; N[b] += f; N[c] += f;
		}
		for (V3& v : N) v = unit(v);
	}

	Shape Shape::wing(float span, const std::function<float(float)>& chord, const std::function<float(float)>& sweep, float thick, const Paint& paint)
	{
		return loft(16, 16, true, [&](float u, float v) {
			const float c = chord(u), a = v * Tau, x = std::cos(a), t = thick * c * (1.f - u * .5f);
			return V3(sweep(u) + x * c * .5f, span * u, std::sin(a) * t * (.35f + .65f * std::sqrt(std::max(0.f, (x + 1.f) / 2.f)))); }, paint);
	}
	Shape Shape::ball(float rx, float ry, float rz, const V3& color)
	{
		return loft(14, 18, true, [=](float u, float v) { const float a = u * Pi, r = std::sin(a); return V3(std::cos(v * Tau) * r * rx, std::cos(a) * ry, std::sin(v * Tau) * r * rz); }, [=](const V3&, float) { return color; });
	}
	Shape& Shape::place(float px, float py, float pz, float rx, float rz, float k)
	{
		const float cz = std::cos(rz), sz = std::sin(rz), cx = std::cos(rx), sx = std::sin(rx);
		const auto turn = [=](const V3& p) { const float a = p.x * cz - p.y * sz, b = p.x * sz + p.y * cz; return V3(a, b * cx - p.z * sx, b * sx + p.z * cx); };
		for (V3& p : P) p = turn(p * k) + V3(px, py, pz);
		for (V3& n : N) n = turn(n);
		return *this;
	}
	Shape& Shape::rotateY(float a)
	{
		const float c = std::cos(a), s = std::sin(a); const auto turn = [=](const V3& p) { return V3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); };
		for (V3& p : P) p = turn(p);
		for (V3& n : N) n = turn(n);
		return *this;
	}
	Shape& Shape::add(const Shape& o)
	{
		const int k = static_cast<int>(P.size());
		P.insert(P.end(), o.P.begin(), o.P.end()); N.insert(N.end(), o.N.begin(), o.N.end()); C.insert(C.end(), o.C.begin(), o.C.end()); T.insert(T.end(), o.T.begin(), o.T.end());
		for (int i : o.I) I.push_back(i + k);
		return *this;
	}

	// ---------- great white ----------
	namespace
	{
		const std::vector<float> Top = { -2.75f, .12f, -2.4f, .14f, -1.8f, .27f, -1.f, .57f, -.2f, .84f, .6f, .93f, 1.4f, .82f, 1.9f, .69f, 2.4f, .50f, 2.8f, .29f, 3.f, .13f, 3.08f, 0.f };
		const std::vector<float> Bottom = { -2.75f, .11f, -2.4f, .13f, -1.8f, .25f, -1.f, .53f, -.2f, .82f, .6f, .90f, 1.4f, .76f, 3.f, .5f };
		const std::vector<float> Wide = { -2.75f, .13f, -2.4f, .19f, -1.8f, .24f, -1.f, .48f, -.2f, .73f, .6f, .83f, 1.4f, .77f, 1.9f, .67f, 2.4f, .50f, 2.8f, .30f, 3.f, .15f, 3.08f, .01f };
		const V3 Slate(.052f, .068f, .078f), Belly(.47f, .49f, .47f);
		const V3 Suit(.014f, .017f, .022f), Panel(.46f, .025f, .018f), Flesh(.485f, .191f, .078f), Hair(.195f, .084f, .021f);

		float lipLine(float x) { return mix(-.32f, -.10f, clampf((x - 1.3f) / 1.75f, 0.f, 1.f)); }
		V3 hide(const V3& p, float) { const float n = noiseOn(p, 2.2f), k = smooth(-.05f, .06f, p.y + .20f + n * .30f), m = 1.f + n * .55f + noiseOn(p, 9.f) * .35f; return mix(Belly * (1.f + n * .15f), Slate * m, k); }
		V3 finSkin(const V3& p, float u) { return Slate * (1.f + noiseOn(p, 5.f) * .5f - u * .3f); }
		Shape::Paint flat(const V3& c) { return [c](const V3&, float) { return c; }; }
	}

	Shape models::sharkBody()
	{
		Shape b = Shape::loft(64, 44, true, [](float u, float v) {
			const float x = mix(-2.75f, 1.42f, u), a = v * Tau, s = std::sin(a);
			return V3(x, s > 0.f ? curve(Top, x) * power(s, .94f) : -curve(Bottom, x) * power(-s, .88f), curve(Wide, x) * std::cos(a)); }, hide);
		b.add(Shape::wing(1.12f, [](float u) { return (1.15f * power(1.f - u, .72f) + .05f) * .95f; }, [](float u) { return -.62f * u - .25f * u * u; }, .11f, finSkin).place(.1f, .82f, 0.f));
		b.add(Shape::wing(.22f, [](float u) { return .26f * (1.f - u) + .04f; }, [](float u) { return -.2f * u; }, .12f, finSkin).place(-1.75f, .24f, 0.f));
		for (float s : { -1.f, 1.f })
		{
			b.add(Shape::wing(1.75f, [](float u) { return .78f * power(1.f - u, .6f) + .04f; }, [](float u) { return -.55f * u - .55f * u * u; }, .11f,
				[s](const V3& p, float) { return p.z * s < 0.f && p.y < 1.35f ? Belly * .85f : Slate * .95f; }).place(.62f, -.42f, s * .62f, s * 1.98f));
			b.add(Shape::wing(.42f, [](float u) { return .4f * (1.f - u) + .04f; }, [](float u) { return -.3f * u; }, .11f, finSkin).place(-1.35f, -.33f, s * .26f, s * 2.4f));
			for (int i = 0; i < 5; i++) // gill slits
			{
				const float x0 = 1.27f - static_cast<float>(i) * .135f;
				b.add(Shape::loft(12, 6, true, [s, x0](float u, float v) {
					const float t = mix(-.52f, .52f, u), a = v * Tau, w = .022f * std::sin(Pi * clampf(u, .03f, .97f)), x = x0 - .09f * (1.f - t * t * 3.f) + std::cos(a) * w, top = curve(Top, x), y = t * top;
					return V3(x, y, s * (curve(Wide, x) * std::sqrt(std::max(0.f, 1.f - y / top * (y / top))) + .004f + std::sin(a) * .012f)); }, flat(V3(.008f, .010f, .012f))));
			}
			b.add(Shape::loft(14, 8, true, [s](float u, float v) { const float a = v * Tau; return V3(mix(-2.7f, -1.9f, u), std::sin(a) * .03f, s * (.13f + .10f * std::sin(Pi * u) + std::cos(a) * .05f)); }, finSkin));
		}
		b.add(Shape::wing(1.38f, [](float u) { return .62f * power(1.f - u, .7f) + .05f; }, [](float u) { return -.62f * u - .3f * u * u; }, .09f, finSkin).place(-2.7f, .02f, 0.f));
		b.add(Shape::wing(1.12f, [](float u) { return .58f * power(1.f - u, .7f) + .05f; }, [](float u) { return -.45f * u - .25f * u * u; }, .09f, finSkin).place(-2.7f, -.02f, 0.f, Pi));
		return b;
	}

	Shape models::sharkJaw(bool upper)
	{
		const float len = upper ? 1.70f : 1.30f, rx = upper ? 1.14f : 1.06f, rz = upper ? .62f : .57f, sg = upper ? -1.f : 1.f;
		const V3 gum(.42f, .10f, .10f), raw(.20f, .018f, .020f), dark(.012f, .002f, .003f);
		const auto half = [upper](float x) { return upper ? curve(Wide, x) * .985f : .635f * power(1.f - power((x - 1.3f) / 1.38f, 2.4f), .5f); };
		Shape j = Shape::loft(34, 30, false, [&](float u, float v) {
			const float x = mix(1.26f, Hinge + len - .02f, power(u, .8f)), a = v * Pi, s = std::sin(a), w = half(x), m = lipLine(x);
			return V3(x, upper ? m + (curve(Top, x) - m) * power(s, .85f) : m - .03f - mix(.47f, .10f, power(u, 1.6f)) * power(s, .7f), w * std::cos(a)); }, hide);
		j.add(Shape::loft(18, 20, false, [&](float u, float v) {
			const float x = mix(1.27f, Hinge + len - .03f, u), k = v * 2.f - 1.f;
			return V3(x, lipLine(x) + (upper ? 1.f : -.7f) * .26f * (1.f - k * k) * (1.f - u * u) - (upper ? 0.f : .03f), k * half(x) * .985f); },
			[&](const V3&, float u) { return mix(dark, raw, smooth(.05f, .8f, u)); }));
		const auto arc = [=](float b, float k) { const float x = 1.47f + rx * k * std::cos(b); return V3(x, lipLine(x), rz * k * std::sin(b)); };
		j.add(Shape::loft(40, 10, true, [&](float u, float v) {
			const float b = mix(-1.5f, 1.5f, u), a = v * Tau, r = .062f; const V3 c = arc(b, 1.f);
			return V3(c.x + std::cos(b) * std::cos(a) * r, c.y + sg * .015f + std::sin(a) * r * 1.15f, c.z + std::sin(b) * std::cos(a) * r); },
			[&](const V3& p, float) { return gum * (1.f + noiseOn(p, 12.f) * .6f); }));
		Dice dice; dice.gen.seed(5);
		for (int row = 0; row < 2; row++)
		{
			const int n = row == 0 ? (upper ? 22 : 24) : 19; const float back = row == 0 ? 1.f : .87f, size = row == 0 ? (upper ? .235f : .19f) : .13f;
			for (int i = 0; i < n; i++)
			{
				const float b = mix(-1.42f, 1.42f, (static_cast<float>(i) + .5f) / static_cast<float>(n)), tall = size * (.62f + .5f * std::cos(b)) * dice.range(.88f, 1.1f), w = (upper ? .062f : .042f) * (row == 0 ? 1.f : .8f), lean = dice.range(-.12f, .12f), cb = std::cos(b), sb = std::sin(b); const V3 c = arc(b, back);
				j.add(Shape::loft(5, 8, true, [=](float u, float v) {
					const float a = v * Tau, e = (1.f - power(u, 1.25f)) * w, along = std::cos(a) * e + lean * u * tall * .4f, outward = std::sin(a) * e * .36f - u * u * tall * .16f;
					return V3(c.x - sb * along + cb * outward, c.y + sg * (.03f + u * tall), c.z + cb * along + sb * outward); },
					[](const V3&, float u) { return V3(.92f, .78f + .1f * u, .56f + .22f * u); }));
			}
		}
		if (upper) for (float s : { -1.f, 1.f })
		{
			j.add(Shape::ball(.05f, .017f, .028f, V3(.01f, .01f, .01f)).place(2.72f, .015f, s * curve(Wide, 2.72f) * .97f));
			j.add(Shape::ball(.082f, .082f, .082f, V3(.002f, .002f, .002f)).place(2.02f, .17f, s * (curve(Wide, 2.02f) * .945f - .015f)));
		}
		j.place(-Hinge, 0.f, 0.f); return j;
	}

	Shape models::sharkThroat()
	{
		return Shape::loft(2, 28, true, [](float u, float v) { return V3(1.30f + .01f * u, std::sin(v * Tau) * .74f * u, std::cos(v * Tau) * .76f * u); }, flat(V3(.006f, .001f, .001f)));
	}

	// ---------- board ----------
	static float bite(float t, float c, float r, int i) { const float d = (t - c) / r; return d * d < 1.f ? .34f * std::sqrt(1.f - d * d) + .02f * std::sin(static_cast<float>(i) * 1.9f) : 0.f; }
	void models::rail(int i, int lives, float& beach, float& wave)
	{
		const float t = static_cast<float>(i) / 90.f, w = .3f * power(std::sin(Pi * std::pow(mix(.05f, 1.f, t), .85f)), .62f);
		beach = w - (lives < 3 ? bite(t, .2f, .12f, i) : 0.f); wave = -w + (lives < 2 ? bite(t, .72f, .13f, i) : 0.f);
	}
	Shape models::board(int lives)
	{
		Shape b = Shape::loft(90, 28, true, [lives](float u, float v) {
			float r0, r1; rail(static_cast<int>(std::lround(u * 90.f)), lives, r0, r1); const float x = u * 2.5f - 1.25f, a = v * Tau, s = std::sin(a);
			const float th = .046f * std::min(1.f, 6.f * (1.f - std::fabs(x) / 1.27f) + .25f), rock = (x > .3f ? (x - .3f) * (x - .3f) * .22f : 0.f) + (x < -.8f ? (x + .8f) * (x + .8f) * .15f : 0.f);
			return V3(x, .04f + (s < 0.f ? -1.f : 1.f) * power(std::fabs(s), .75f) * th + rock, -((r0 + r1) / 2.f + (r0 - r1) / 2.f * std::cos(a))); },
			[lives](const V3& p, float u) {
			const int i = static_cast<int>(std::lround(u * 90.f)); float r0, r1, f0, f1; rail(i, lives, r0, r1); rail(i, 3, f0, f1); const float z = -p.z;
			const bool cut = z > 0.f ? f0 - r0 > .02f : r1 - f1 > .02f;
			if (cut && std::fabs(z - (z > 0.f ? r0 : r1)) < .07f) return V3(.62f, .47f, .27f);     // torn foam core
			if (std::fabs(z) < .009f) return V3(.20f, .10f, .04f);                                 // stringer
			if (std::fabs(z) / std::max(.02f, f0) > .80f) return V3(.88f, .42f, .05f);
			if ((p.x > .45f && p.x < .62f) || (p.x > .66f && p.x < .72f)) return V3(.62f, .035f, .025f);
			return V3(.84f, .82f, .74f); });
		b.add(Shape::loft(10, 12, false, [lives](float u, float v) { return V3(mix(-1.08f, -.72f, u), .098f + .012f * std::sin(Pi * v) + (u < .12f ? .03f : 0.f), (v - .5f) * .30f * (.7f + .3f * u) + (lives < 3 ? .05f : 0.f)); },
			[](const V3& p, float) { const float c = std::sin(p.x * 110.f) * std::sin(p.z * 110.f) > 0.f ? .035f : .018f; return V3(c, c, c); }));
		static const float fins[3][3] = { { -1.f, 0.f, .9f }, { -.78f, .15f, 1.f }, { -.78f, -.15f, 1.f } };
		for (const auto& f : fins) b.add(Shape::wing(.2f, [](float u) { return .15f * (1.f - u * .8f); }, [](float u) { return -.11f * u; }, .07f, flat(V3(.03f, .03f, .03f))).place(f[0], 0.f, f[1], Pi, 0.f, f[2]));
		return b;
	}

	// ---------- scenery ----------
	Shape models::gullWing(float side)
	{
		return Shape::loft(8, 8, true, [side](float u, float v) { const float a = v * Tau, c = .30f * power(1.f - u, .55f) + .015f; return V3(std::cos(a) * c * .5f - u * u * .42f + std::sin(u * 3.f) * .10f, std::sin(a) * .025f * (1.f - u) + std::sin(u * 2.6f) * .14f, side * u * 1.15f); },
			[](const V3&, float u) { return u > .82f ? V3(.03f, .03f, .03f) : V3(.55f, .56f, .58f); });
	}
	Shape models::gullBody()
	{
		return Shape::loft(12, 10, true, [](float u, float v) { const float a = v * Tau, r = .115f * power(std::sin(Pi * mix(.04f, .97f, u)), .8f); return V3(mix(-.5f, .45f, u), std::sin(a) * r, std::cos(a) * r); }, [](const V3&, float u) { return u > .97f ? V3(.6f, .3f, .03f) : V3(.75f, .75f, .75f); });
	}
	Shape models::ring()
	{
		return Shape::loft(60, 8, true, [](float u, float v) { const float a = u * Tau, b = v * Tau, r = 1.6f + std::cos(b) * .035f; return V3(std::sin(b) * .035f, std::sin(a) * r, std::cos(a) * r); }, flat(V3(1.f, .62f, .25f)));
	}
	Shape models::island()
	{
		const auto peak = [](float x, float z, float a, float b, float r, float tall) { const float p = (x - a) / r, q = (z - b) / (r * .7f); return tall * std::exp(-std::sqrt(p * p + q * q) * 1.5f); };
		Shape s = Shape::loft(110, 260, false, [&](float u, float v) {
			const float x = (v - .5f) * 1000.f, z = (u - .5f) * 420.f; float ridge = 0.f, a = 1.f, f = .011f;
			for (int o = 0; o < 6; o++) { ridge += (1.f - std::fabs(noise(x * f + 40.f, z * f + 40.f, 64)) * 2.6f) * a; a *= .5f; f *= 2.05f; }
			return V3(x, (peak(x, z, -120.f, 0.f, 190.f, 300.f) + peak(x, z, 150.f, 40.f, 170.f, 190.f) + peak(x, z, 330.f, 0.f, 130.f, 90.f) + peak(x, z, -330.f, 20.f, 120.f, 80.f)) * (.52f + ridge * .30f) - 16.f, z); });
		if (s.N[s.N.size() / 2].y < 0.f) { for (size_t i = 0; i < s.I.size(); i += 3) std::swap(s.I[i + 1], s.I[i + 2]); s.smoothNormals(); }
		for (size_t i = 0; i < s.P.size(); i++) // rock where it is steep, jungle where soil can hold
		{
			const V3 p = s.P[i]; const float slope = s.N[i].y, n = noise(p.x * .05f + 9.f, p.z * .05f, 64);
			s.C[i] = mix(V3(.075f, .058f, .045f), V3(.030f, .062f, .020f), smooth(.45f, .75f, slope + n * .3f)) * (1.f + n * .7f);
		}
		s.rotateY(-Pi / 2.f + .18f).place(1500.f, 0.f, 250.f); return s;
	}

	// ---------- surfer ----------
	namespace
	{
		enum Mesh { mThigh, mShin, mArm, mFore, mSuitBall, mPanelBall, mTorso, mHead, mHand, mFoot, mLeash, MeshCount };
		enum Slot { sThighB, sThighF = 3, sShinB = 6, sShinF = 9, sArmB = 12, sArmF = 15, sForeB = 18, sForeF = 21, sTorso = 24, sHead, sHandB, sHandF, sFootB, sFootF, sLeash, SlotCount };

		Shape muscle(const V3& color, std::vector<float> profile)
		{
			return Shape::loft(16, 16, true, [profile](float u, float v) { const float r = curve(profile, u), a = v * Tau; return V3(.5f - u, std::sin(a) * r, std::cos(a) * r); }, flat(color));
		}
		Shape torso()
		{
			const std::vector<float> W = { 0.f, .10f, .1f, .150f, .32f, .128f, .62f, .165f, .82f, .190f, .93f, .135f, 1.f, .058f }, D = { 0.f, .09f, .12f, .115f, .35f, .092f, .68f, .115f, .85f, .092f, 1.f, .055f };
			Shape t = Shape::loft(26, 26, true, [&](float u, float v) {
				const float a = v * Tau, c = std::cos(a), s = std::sin(a);
				return V3(s * curve(D, u) * (s < 0.f ? 1.f - .22f * std::exp(-c * c * 14.f) * smooth(.2f, .6f, u) : 1.05f), u * .60f - .06f, c * curve(W, u)); }, flat(Suit));
			t.add(Shape::loft(12, 6, true, [](float u, float v) { const float a = v * Tau; return V3(-.082f - .012f * std::sin(u * 3.1f) + std::sin(a) * .006f, .12f + u * .30f, std::cos(a) * .008f); }, flat(Panel)));
			return t;
		}
		Shape head()
		{
			Shape g = Shape::loft(22, 22, true, [](float u, float v) {
				const float a = v * Tau, y = std::cos(u * Pi), r = std::sin(u * Pi), low = smooth(.1f, -1.f, y), s = std::sin(a);
				return V3(s * r * mix(.098f, .076f, low) + low * .022f + (s > .8f ? .012f * std::exp(-(y + .12f) * (y + .12f) * 30.f) : 0.f), y * .128f, std::cos(a) * r * mix(.080f, .054f, low)); }, flat(Flesh));
			g.add(Shape::loft(8, 14, true, [](float u, float v) { const float r = mix(.045f, .058f, u); return V3(std::sin(v * Tau) * r - .018f, -.075f - u * .15f, std::cos(v * Tau) * r); }, flat(Flesh)));
			for (float s : { -1.f, 1.f }) g.add(Shape::ball(.018f, .030f, .011f, Flesh).place(-.004f, -.012f, s * .079f));
			g.add(Shape::loft(14, 24, true, [](float u, float v) { const float a = v * Tau, t = u * (std::sin(a) > .3f ? .36f : .58f) * Pi, r = std::sin(t); return V3(std::sin(a) * r * .106f - .006f, std::cos(t) * .137f + .003f, std::cos(a) * r * .088f); }, flat(Hair * .6f)));
			Dice dice; dice.gen.seed(9);
			for (int i = 0; i < 92; i++) // wet locks from the crown down
			{
				const float a = dice.range(.15f, .85f) * Tau + Pi / 2.f, side = std::sin(a), start = dice.range(.02f, .30f), stop = side > .1f ? dice.range(.42f, .5f) : dice.range(.60f, .80f), w = dice.range(.009f, .020f), twist = dice.range(-.35f, .35f), lift = dice.range(0.f, .05f), tone = dice.range(.45f, 1.35f), k0 = static_cast<float>(i);
				g.add(Shape::loft(9, 5, true, [=](float u, float v) {
					const float t = mix(start, stop, u) * Pi, b = a + twist * u, k = 1.02f + lift * u + .03f * std::sin(u * 9.f + k0), r = std::sin(t), q = v * Tau, wd = w * power(std::sin(Pi * mix(.12f, .97f, u)), .6f), sb = std::sin(b), cb = std::cos(b), cq = std::cos(q), sq = std::sin(q);
					return V3(sb * r * .110f * k - .006f - (side < 0.f ? u * u * .035f : 0.f) + cb * cq * wd + sb * sq * wd * .45f, std::cos(t) * .141f * k + (1.f - r) * sq * wd * .5f, cb * r * .091f * k - sb * cq * wd + cb * sq * wd * .45f); }, flat(Hair * tone)));
			}
			return g;
		}
		Shape hand() // fingers point backwards along the limb
		{
			Shape g = Shape::ball(.048f, .015f, .032f, Flesh);
			for (int i = 0; i < 4; i++) { const float k = static_cast<float>(i) - 1.5f; Shape f = Shape::ball(.036f, .0075f, .0075f, Flesh); f.rotateY(k * .12f).place(-.07f + std::fabs(k) * .006f, 0.f, k * .017f); g.add(f); }
			Shape thumb = Shape::ball(.03f, .009f, .009f, Flesh); thumb.rotateY(.7f).place(-.018f, 0.f, .036f); g.add(thumb); return g;
		}
		Shape foot() // toes point at the wave
		{
			const std::vector<float> W = { 0.f, .012f, .12f, .034f, .5f, .034f, .8f, .046f, 1.f, .016f }, H = { 0.f, .02f, .15f, .05f, .4f, .042f, .8f, .018f, 1.f, .008f };
			return Shape::loft(12, 12, true, [&](float u, float v) { const float a = v * Tau, t = curve(H, u); return V3(std::cos(a) * curve(W, u), std::max(0.f, std::sin(a) * t + t * .7f), .07f - u * .23f); }, flat(Flesh));
		}
		V3 bend(const V3& a, const V3& b, float la, float lb, const V3& hint) // knee or elbow for two bones of fixed length
		{
			const V3 d = unit(b - a); const float l = std::min(length(b - a), (la + lb) * .995f), x = (la * la - lb * lb + l * l) / (2.f * l);
			return a + d * x + unit(hint - d * dot(hint, d)) * std::sqrt(std::max(0.f, la * la - x * x));
		}
	}

	Surfer::Surfer() : meshes(MeshCount), parts(SlotCount)
	{
		meshes[mThigh] = muscle(Suit, { 0.f, .112f, .3f, .108f, .7f, .080f, 1.f, .064f }); meshes[mShin] = muscle(Suit, { 0.f, .062f, .28f, .071f, .6f, .052f, .88f, .036f, 1.f, .040f });
		meshes[mArm] = muscle(Panel, { 0.f, .066f, .35f, .058f, .75f, .044f, 1.f, .041f }); meshes[mFore] = muscle(Suit, { 0.f, .042f, .25f, .046f, .7f, .031f, 1.f, .024f });
		meshes[mSuitBall] = Shape::ball(1.f, 1.f, 1.f, Suit); meshes[mPanelBall] = Shape::ball(1.f, 1.f, 1.f, Panel);
		meshes[mTorso] = torso(); meshes[mHead] = head(); meshes[mHand] = hand(); meshes[mFoot] = foot();
		meshes[mLeash] = Shape::loft(40, 8, true, [](float u, float v) { const float a = u * Tau, b = v * Tau, r = .046f + std::cos(b) * .014f; return V3(std::cos(a) * r, std::sin(b) * .014f, std::sin(a) * r); }, flat(Panel));
		const auto bone = [this](int slot, int mesh, int ball, float a, float b) {
			const size_t k = static_cast<size_t>(slot); parts[k].mesh = mesh; parts[k + 1].mesh = parts[k + 2].mesh = ball; parts[k + 1].pose.scale = V3(a, a, a); parts[k + 2].pose.scale = V3(b, b, b); };
		bone(sThighB, mThigh, mSuitBall, .111f, .064f); bone(sThighF, mThigh, mSuitBall, .111f, .064f); bone(sShinB, mShin, mSuitBall, .063f, .038f); bone(sShinF, mShin, mSuitBall, .063f, .038f);
		bone(sArmB, mArm, mPanelBall, .068f, .041f); bone(sArmF, mArm, mPanelBall, .068f, .041f); bone(sForeB, mFore, mSuitBall, .041f, .025f); bone(sForeF, mFore, mSuitBall, .041f, .025f);
		parts[sTorso].mesh = mTorso; parts[sHead].mesh = mHead; parts[sHandB].mesh = parts[sHandF].mesh = mHand; parts[sFootB].mesh = parts[sFootF].mesh = mFoot; parts[sLeash].mesh = mLeash;
		pose(.3f, 0.f, .3f, 0.f);
	}

	void Surfer::limb(int at, const V3& a, const V3& b)
	{
		const size_t k = static_cast<size_t>(at); Pose& q = parts[k].pose; q.p = (a + b) * .5f; q.b = look(a - b, V3(0.f, 1.f, 0.f)); q.scale = V3(length(a - b), 1.f, 1.f);
		parts[k + 1].pose.p = a; parts[k + 2].pose.p = b;
	}

	void Surfer::pose(float crouch, float lean, float arms, float t)
	{
		const float sway = std::sin(t * 5.f) * .03f;
		const V3 hip(-.08f, .86f - crouch * .34f, -lean * .10f + .07f), neck(.12f + crouch * .16f, hip.y + .50f - crouch * .09f, hip.z - .08f - lean * .20f);
		const V3 fb(-.50f, .13f, .03f), ff(.40f, .13f, -.02f), up = unit(neck - hip); V3 across = unit(V3(-.38f, 0.f, 1.f)); across = unit(across - up * dot(across, up));
		Basis chest; chest.u = up; chest.s = across; chest.f = cross(up, across);
		parts[sTorso].pose.p = hip; parts[sTorso].pose.b = chest;
		const V3 hb = hip + across * .075f + V3(-.03f, .01f, 0.f), hf = hip - across * .075f + V3(.03f, .01f, 0.f);
		const V3 kb = bend(hb, fb, .43f, .42f, V3(.35f, .3f, -1.f)), kf = bend(hf, ff, .43f, .42f, V3(.9f, .4f, -.7f));
		limb(sThighB, hb, kb); limb(sThighF, hf, kf); limb(sShinB, kb, fb); limb(sShinF, kf, ff);
		parts[sFootB].pose.p = V3(-.50f, .092f, .03f); parts[sFootF].pose.p = V3(.40f, .092f, -.02f); parts[sFootB].pose.b = yaw(-.15f); parts[sFootF].pose.b = yaw(.55f); parts[sLeash].pose.p = V3(-.50f, .165f, .03f);
		const V3 sb = neck + across * .165f - up * .075f, sf = neck - across * .165f - up * .075f;
		const V3 wb = sb + V3(-.22f, -.03f + arms * .20f + sway, .40f + lean * .06f), wf = sf + V3(.30f, -.10f + arms * .24f - sway, -.34f + lean * .06f);
		const V3 eb = bend(sb, wb, .28f, .26f, V3(-.3f, -1.f, 0.f)), ef = bend(sf, wf, .28f, .26f, V3(-.2f, -1.f, 0.f));
		limb(sArmB, sb, eb); limb(sArmF, sf, ef); limb(sForeB, eb, wb); limb(sForeF, ef, wf);
		parts[sHandB].pose.b = parts[sForeB].pose.b; parts[sHandB].pose.p = wb + unit(wb - eb) * .03f; parts[sHandF].pose.b = parts[sForeF].pose.b; parts[sHandF].pose.p = wf + unit(wf - ef) * .03f;
		parts[sHead].pose.p = neck + up * .19f + V3(.035f, .02f, 0.f); parts[sHead].pose.b = yaw(.12f - lean * .2f) * pitch(-.12f) * roll(lean * .12f);
	}
}
