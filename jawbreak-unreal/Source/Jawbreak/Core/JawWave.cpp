#include "JawWave.h"

namespace jaw
{
	Wave::Wave() : P(NX * NU), N(NX * NU), D(NX * NU), tips(NX)
	{
		for (int i = 0; i < NX; i++) xs[i] = -18.f + 300.f * std::pow(static_cast<float>(i) / (NX - 1.f), 1.9f);
		for (float& t : track) t = .45f;
		for (int i = 0; i < NX - 1; i++) for (int j = 0; j < NU - 1; j++)
		{
			const int a = i * NU + j, b = a + NU;
			for (int k : { a, b, a + 1, b, b + 1, a + 1 }) I.push_back(k);
		}
	}

	void Wave::splash(const V3& p, float size) { ringNext = (ringNext + 1) % Rings; rings[ringNext].p = p; rings[ringNext].age = .01f; rings[ringNext].size = size; }

	void Wave::tick(const Sim& s, float dt)
	{
		trackDist += s.speed * dt;
		const int steps = std::min(63, static_cast<int>(trackDist / TrackStep)); trackDist -= static_cast<float>(steps) * TrackStep;
		if (steps > 0) { for (int i = 63; i >= steps; i--) track[i] = track[i - steps]; for (int i = 0; i < steps; i++) track[i] = s.air ? -9.f : s.u; }
		for (Ring& r : rings) if (r.age > 0.f) { r.age += dt; r.p.x -= s.speed * .8f * dt; if (r.age > 1.3f) r.age = 0.f; }
		build(s);
	}

	void Wave::build(const Sim& s)
	{
		for (int i = 0; i < NX; i++)
		{
			const float x = xs[i], c = s.curlAt(x), tall = s.L * Sim::sizeAt(x), A = Sim::angleAt(c), z0 = Sim::bendAt(x), R = tall / A; float y = 0.f, z = 0.f;
			const float tr = clampf(-x / TrackStep, 0.f, 62.f); const int ti = static_cast<int>(tr); const float wake = mix(track[ti], track[ti + 1], tr - static_cast<float>(ti));
			size_t o = static_cast<size_t>(i * NU + Flat);
			for (int j = 0; j < Face; j++)
			{
				const float v = static_cast<float>(j) / (Face - 1.f); y = R * (1.f - std::cos(A * v)); z = -R * std::sin(A * v);
				P[o] = V3(x, y, z + z0); D[o++] = Data{ v, 0.f, c, wake };
			}
			const float X = x + s.dist, lump = std::sin(X * .9f) * .5f + std::sin(X * 2.3f + 1.f) * .3f + std::sin(X * .37f + 2.f) * .6f;
			const float len = tall * mix(.62f, 1.15f, c * c) / Lip, cs = smooth(0.f, 1.f, c);
			for (int j = 1; j <= Lip; j++) // a rounded crest while open, a thrown sheet when it curls
			{
				const float w = static_cast<float>(j) / Lip, a = mix(mix(A, -.35f, smooth(0.f, .6f, w)), mix(A, 4.45f, w), cs), b = w * w * c * lump;
				y += std::sin(a) * len; z -= std::cos(a) * len;
				P[o] = V3(x, y + b * .35f, z + b * .7f + z0); D[o++] = Data{ 1.f + w * .7f, smooth(.5f, 1.f, w) * smooth(.12f, .5f, c) * .72f, c, wake };
			}
			Tip& tip = tips[static_cast<size_t>(i)]; tip.p = V3(x, y, z + z0); tip.curl = c;
			const float drop = std::max(0.f, y) * smooth(.72f, .97f, c);
			for (int j = 1; j <= Fall; j++)
			{
				const float w = static_cast<float>(j) / Fall;
				P[o] = V3(x, y - drop * w, z + w * w * 1.2f * c + c * lump * (.7f + .5f * std::sin(X * 1.3f + w * 3.f)) + z0);
				D[o++] = Data{ 1.7f + w * .3f, smooth(.1f, .5f, c) * mix(.72f, 1.f, w), c, wake };
			}
			const float land = tip.land = smooth(.8f, .97f, c), zl = z + 1.2f; o = static_cast<size_t>(i * NU);
			for (int j = 0; j < Flat; j++) // flat water in front, whitewater where the lip lands
			{
				const float f = 1.f - static_cast<float>(j) / Flat, pz = 2.2f * s.L * f + 500.f * std::pow(f, 5.f), d = pz - zl, foam = land * std::exp(d > 0.f ? -d * .05f : -d * d * .12f);
				const float py = std::sin(pz * .13f + X * .07f + s.time) * .25f * smooth(8.f, 30.f, pz) + foam * (.9f + .55f * std::sin(X * 1.1f + pz * .9f) + .4f * std::sin(X * 2.1f - pz * 1.7f));
				P[o] = V3(x, py, pz + z0); D[o++] = Data{ -pz / s.L, foam, c, wake };
			}
		}
		const auto at = [this](int i, int j) { return P[static_cast<size_t>(i * NU + j)]; };
		for (int i = 0; i < NX; i++) for (int j = 0; j < NU; j++)
			N[static_cast<size_t>(i * NU + j)] = unit(cross(at(std::min(i + 1, NX - 1), j) - at(std::max(i - 1, 0), j), at(i, std::min(j + 1, NU - 1)) - at(i, std::max(j - 1, 0))));
	}
}
