#include "JawSpray.h"

namespace jaw
{
	static const V3 Ahead(1.f, 0.f, 0.f), Sky(0.f, 1.f, 0.f);

	Spray::Spray(Wave& w, Synth& s) : corners(Max * 4), sheet(SN * SR), wave(w), synth(s), dots(Max)
	{
		static const float cu[4] = { 0.f, 1.f, 1.f, 0.f }, cv[4] = { 0.f, 0.f, 1.f, 1.f };
		for (int i = 0; i < Max; i++)
		{
			for (int j = 0; j < 4; j++) { Corner& c = corners[static_cast<size_t>(i * 4 + j)]; c.u = cu[j]; c.v = cv[j]; c.r1 = c.r2 = c.drop = c.alpha = 0.f; }
			for (int k : { 0, 1, 2, 0, 2, 3 }) cornerIndex.push_back(i * 4 + k);
		}
		for (int i = 0; i < SN - 1; i++) for (int j = 0; j < SR - 1; j++) { const int a = i * SR + j, b = a + SR; for (int k : { a, b, a + 1, b, b + 1, a + 1 }) sheetIndex.push_back(k); }
	}

	void Spray::emit(const V3& p, const V3& v, float size, float life, bool drop, bool blood)
	{
		Dot& d = dots[static_cast<size_t>(next)]; next = (next + 1) % Max;
		d.p = p; d.v = v - Ahead * speed; d.size = size; d.life = life; d.age = 0.f; d.drop = drop; d.spin = R(0.f, Tau); d.r1 = R(0.f, 1.f); d.r2 = R(0.f, 1.f);
		d.color = blood ? V3(.30f, .004f, .006f) : V3(.93f, .96f, .98f);
	}

	void Spray::burst(const V3& p, int n, const V3& dir, float force, float size, bool blood)
	{
		for (int i = 0; i < n; i++)
		{
			const float a = R(0.f, Tau), r = R(0.f, 1.f) * force * .6f, f = R(.3f, 1.f) * force;
			const V3 at = p + V3(R(-.8f, .8f), R(-.4f, .4f), R(-.8f, .8f)), v = dir * f + V3(std::cos(a) * r, R(0.f, .5f) * force, std::sin(a) * r);
			emit(at, v, size * R(.5f, 1.6f), R(.4f, 1.1f), false, blood); emit(at, v * 1.2f, R(.04f, .12f), R(.4f, 1.f), true, blood);
		}
	}

	void Spray::crown(const V3& p, const V3& n, float size) // opens like a crown and leaves a ring of foam
	{
		wave.splash(p, size);
		for (int i = 0; i < static_cast<int>(70.f * size); i++)
		{
			const float a = R(0.f, Tau), o = R(2.f, 5.f) * size, up = R(3.f, 8.f) * size; const V3 d(std::cos(a), 0.f, std::sin(a)), v = Ahead * (speed * .75f) + d * o + n * up + Sky * R(0.f, 2.f);
			if (i % 3 == 0) mist(p + d * .5f, v, R(.4f, .9f) * size, R(.5f, 1.f)); else drip(p + d * .5f, v, R(.5f, 1.f));
		}
	}

	void Spray::on(Ev e, const V3& p, const V3& n, float size, const V3& surfer)
	{
		switch (e)
		{
		case Ev::Jump: crown(p, n, size); synth.play(Synth::Jump, .5f); break;
		case Ev::LipLaunch: crown(p, n, size); burst(p, 35, n, 9.f, .5f); slow = .55f; synth.play(Synth::Jump, .7f); break;
		case Ev::Land: crown(p, n, size); synth.play(Synth::Carve, .7f); break;
		case Ev::LipLand: crown(p, n, size); wet = std::max(wet, .7f); shake = std::max(shake, .45f); synth.play(Synth::Splash, .7f); break;
		case Ev::Breach: crown(p, n, size); burst(p, 26, n, 11.f, .6f); synth.play(Synth::Splash, 1.f); break;
		case Ev::MegBreach: crown(p, n, size); burst(p, 90, n, 20.f, 1.5f); shake = 1.2f; wet = 1.f; synth.play(Synth::Splash, 1.f); synth.play(Synth::Meg, 1.f); break;
		case Ev::MegWarn: synth.play(Synth::Meg, 1.f); break;
		case Ev::Stomp: crown(p, n, size); burst(p, 40, n, 9.f, .5f); slow = .5f; wet = std::max(wet, .6f); synth.play(Synth::Splash, .9f); break;
		case Ev::NearMiss: wet = std::max(wet, .5f); flash = .5f; synth.play(Synth::Whoosh, .7f); break;
		case Ev::Lunge: synth.play(Synth::Whoosh, .6f); break;
		case Ev::Award: synth.play(Synth::Score, .5f); break;
		case Ev::Hurt: crown(surfer, Sky, size); burst(surfer, 45, Sky, 7.f, .45f, true); burst(surfer, 30, Sky, 9.f, .5f); wet = shake = bitten = 1.f; synth.play(Synth::Bite, 1.f); break;
		}
	}

	void Spray::tick(const Sim& s, float dt, const V3& surfer)
	{
		speed = s.speed; const bool play = s.mode == Mode::Play, alive = s.mode != Mode::Dead; V3 p, n, t; s.surf(0.f, s.u, p, n, t);
		const float curl = s.curlAt(0.f), k = std::fabs(s.lean), side = s.lean < 0.f ? -1.f : 1.f;
		wet = std::max(0.f, wet - dt * .32f); flash = std::max(0.f, flash - dt * 2.2f); shake = std::max(0.f, shake - dt * 1.6f); bitten = std::max(0.f, bitten - dt * 1.4f);
		rush += ((play && s.pump > 0.f ? .8f : 0.f) + smooth(.3f, .8f, -s.vu) * .6f - rush) * std::min(1.f, dt * 3.5f);
		if (play && s.lead < 16.f) { tube += dt; wet = std::max(wet, smooth(13.f, 6.f, s.lead) * .6f); }
		else if (play && s.lead > 19.f)
		{
			if (tube > 1.6f) // the barrel spits you out in a blast of mist
			{
				wet = flash = 1.f; shake = std::max(shake, .5f); synth.play(Synth::Spit, 1.f);
				for (int i = 0; i < 230; i++)
				{
					const float a = R(0.f, Tau), r = R(1.f, 6.f); const V3 at(R(-16.f, -7.f), 4.5f + std::sin(a) * r * .7f, p.z + 2.f + std::cos(a) * r), v(speed + R(14.f, 34.f), R(-1.f, 3.f), R(-3.f, 3.f));
					if (i % 4 == 0) drip(at, v, R(.6f, 1.3f)); else mist(at, v, R(.6f, 2.f), R(.6f, 1.3f));
				}
			}
			tube = 0.f;
		}
		if (alive && !s.air)
		{
			for (int i = count(260.f, dt); i > 0; i--) { const float w = .6f + k * 2.2f; mist(p + V3(-1.1f + R(-.5f, .3f), .1f, 0.f), Ahead * (speed * R(.45f, .8f)) + n * (w * 2.2f) + t * (side * w * 1.8f) + V3(0.f, R(0.f, 1.5f), R(-.6f, .6f)), R(.08f, .32f) * (1.f + k), R(.3f, .65f)); }
			for (int i = count(140.f + k * 380.f, dt); i > 0; i--) { const float w = R(2.f, 5.f + k * 8.f); drip(p + V3(-1.f + R(-.4f, .3f), .15f, 0.f), Ahead * (speed * R(.3f, .7f)) + n * w + t * (side * w * .6f) + V3(0.f, R(0.f, 2.f), R(-1.f, 1.f)), R(.3f, .8f)); }
			if (curl > .62f && s.u > .2f && s.u < .8f) // trailing hand cuts a line in the wall
			{
				V3 hp, hn, ht; s.surf(-.35f, s.u + 1.45f / s.L, hp, hn, ht);
				for (int i = count(170.f, dt); i > 0; i--) { const V3 v = Ahead * (speed * R(.4f, .7f)) + hn * R(1.f, 4.f) + Sky * R(0.f, 2.f); if (i % 2 == 0) drip(hp + hn * .2f, v, R(.25f, .6f)); else mist(hp + hn * .2f, v, R(.06f, .28f), R(.25f, .6f)); }
			}
			carved -= dt; if (k > .75f && carved <= 0.f && play) { carved = .7f; synth.play(Synth::Carve, .5f); }
		}
		if (alive && s.air) for (int i = count(70.f, dt); i > 0; i--) drip(surfer + V3(-R(.2f, 1.4f), 0.f, R(-.3f, .3f)), V3(speed * .5f, R(-1.f, 1.f), R(-1.f, 1.f)), R(.3f, .7f));
		for (int i = count(620.f, dt); i > 0; i--) // mist torn from the lip, whitewater where it lands
		{
			const Wave::Tip& q = wave.tips[static_cast<size_t>(dice.below(Wave::NX))]; if (q.p.x > 70.f) continue;
			if (q.land > .4f && R(0.f, 1.f) < .5f) mist(V3(q.p.x, R(0.f, 1.5f), q.p.z + R(-1.f, 3.f)), V3(speed * .8f, R(3.f, 9.f), R(-2.f, 5.f)), R(.8f, 2.4f), R(.5f, 1.1f));
			else if (q.curl > .1f && q.curl < .95f) mist(q.p + Ahead * R(-1.f, 1.f), V3(speed * .7f + R(-3.f, 2.f), R(-1.f, 3.f), R(-7.f, 1.f)), R(.3f, 1.3f), R(.5f, 1.3f));
		}
		for (const Shark& q : s.sharks) if (q.h > -1.f) // water pouring off the body
			for (int i = count(q.h > .2f ? (q.kind == Kind::Meg ? 460.f : 190.f) : 40.f, dt); i > 0; i--)
				drip(q.body() + V3(R(-1.6f, 1.6f), R(-.6f, .5f), R(-.8f, .8f)) * q.size, V3(speed * .5f, R(-3.f, 1.f), R(-1.f, 1.f)), R(.4f, .9f));
		for (Dot& d : dots) if (d.age < d.life) { d.age += dt; d.v.y -= (d.drop ? 13.7f : 5.4f) * dt; d.p += d.v * dt; }
		throwSheet(s, dt, p, n, t, side, k);
	}

	void Spray::throwSheet(const Sim& s, float dt, const V3& p, const V3& n, const V3& t, float side, float k)
	{
		const float hard = s.air || s.mode == Mode::Dead ? 0.f : smooth(.12f, .85f, k) + rush * .25f, w = 4.f + hard * 9.5f;
		for (Node& q : nodes) { q.t += dt; q.p.x -= speed * .42f * dt; }
		Node fresh; fresh.p = p + t * (side * .25f) - Ahead; fresh.v = (n + t * (side * 1.05f)) * w + Sky * (1.5f * hard); fresh.k = std::min(1.f, hard); fresh.t = 0.f;
		nodeTime = std::min(nodeTime + dt, .5f);
		while (nodeTime > .02f) { nodeTime -= .02f; first = (first + SN - 1) % SN; nodes[first] = fresh; nodeId = (nodeId + 1) % 4000; }
		nodes[first] = fresh;
		for (int i = 0; i < SN; i++)
		{
			const Node& q = nodes[(first + i) % SN];
			for (int j = 0; j < SR; j++)
			{
				const float f = static_cast<float>(j) / (SR - 1.f); SheetPoint& o = sheet[static_cast<size_t>(i * SR + j)];
				o.p = q.p + V3(-f * q.t * 2.f, q.v.y * f * q.t - 8.f * f * q.t * q.t, q.v.z * f * q.t);
				o.along = static_cast<float>(nodeId - i) * .55f; o.up = f; o.age = clampf(q.t / .75f, 0.f, 1.f); o.strength = q.k * smooth(0.f, .05f, q.t) * smooth(.75f, .45f, q.t);
			}
		}
	}

	void Spray::face(const V3& eye, const V3& right, const V3& up)
	{
		for (int i = 0; i < Max; i++)
		{
			const Dot& d = dots[static_cast<size_t>(i)]; Corner* c = &corners[static_cast<size_t>(i * 4)];
			if (d.age >= d.life) { for (int j = 0; j < 4; j++) { c[j].p = V3(0.f, -50.f, 0.f); c[j].alpha = 0.f; } continue; }
			const float a = d.age / d.life, size = d.size * (d.drop ? 1.f : mix(.7f, 1.7f, a)) * .5f; V3 x, y; float stretch = 1.f;
			if (d.drop) // streak along its path as seen from the camera
			{
				const V3 view = unit(d.p - eye), path = d.v - view * dot(d.v, view); y = unit(path); x = unit(cross(view, y)); stretch = 1.1f + length(path) * .010f / std::max(.02f, d.size);
			}
			else { const float cs = std::cos(d.spin), sn = std::sin(d.spin); x = right * cs + up * sn; y = up * cs - right * sn; }
			const float alpha = (a < .3f ? mix(1.f, .75f, a / .3f) : mix(.75f, 0.f, (a - .3f) / .7f)) * smooth(1.5f, 5.f, length(d.p - eye));
			for (int j = 0; j < 4; j++) { c[j].p = d.p + x * ((c[j].u * 2.f - 1.f) * size) + y * ((c[j].v * 2.f - 1.f) * size * stretch); c[j].color = d.color; c[j].r1 = d.r1; c[j].r2 = d.r2; c[j].drop = d.drop ? 1.f : 0.f; c[j].alpha = alpha; }
		}
	}
}
