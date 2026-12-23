#include "JawSim.h"

namespace jaw
{
	void Sim::surf(float x, float at, V3& p, V3& n, V3& up) const
	{
		if (at <= 0.f) { p = V3(x, 0.f, -at * L + bendAt(x)); n = V3(0.f, 1.f, 0.f); up = V3(0.f, 0.f, -1.f); return; }
		const float a = angleAt(curlAt(x)), r = L * sizeAt(x) / a, s = std::sin(a * at), c = std::cos(a * at);
		p = V3(x, r * (1.f - c), -r * s + bendAt(x)); n = V3(0.f, c, s); up = V3(0.f, s, -c);
	}

	void Sim::begin()
	{
		sharks.clear(); spareOn = false;
		mode = Mode::Play; L = 16.f; u = .5f; vu = h = vh = spin = spun = 0.f; air = false; lead = 24.f; lives = 3; score = 0.f; combo = 0;
		set = 1; setTime = 0.f; safe = 1.f; spawnTime = 1.2f; stomps = 0; barrel = 0.f; megOut = false; deadTime = 0.f; wantJump = 0.f;
		onToast("Ride", false);
	}

	void Sim::award(int points, const std::string& text)
	{
		combo = std::min(combo + 1, 9); comboTime = 5.f;
		const int total = points * mult(); score += static_cast<float>(total);
		onToast(text + " +" + std::to_string(total), false);
		onEvent(Ev::Award, V3(), V3(0.f, 1.f, 0.f), 1.f);
	}

	void Sim::hurt(Kind by)
	{
		if (mode != Mode::Play || safe > 0.f) return;
		lives--; safe = 2.f; combo = 0; cause = by;
		V3 p, n, t; surf(0.f, u, p, n, t);
		onEvent(Ev::Hurt, p + n * h, V3(0.f, 1.f, 0.f), 1.7f);
		if (lives <= 0) { mode = Mode::Dead; deadTime = 0.f; return; }
		static const char* const words[3] = { "Chomp", "Board bitten", "That was your fin" };
		onToast(by == Kind::Foam ? "Foam ball got you" : words[dice.below(3)], true);
	}

	bool Sim::spawn(Kind kind, bool high)
	{
		if (static_cast<int>(sharks.size()) >= MaxSharks) return false;
		Shark s; s.kind = kind; s.id = nextId++; s.u = clampf(u + dice.range(-.35f, .35f), .05f, .9f); s.size = dice.range(1.f, 1.25f); s.phase = dice.range(0.f, 6.f);
		if (kind == Kind::Leaper) { s.h = -3.f; s.u = clampf(u + dice.range(-.12f, .12f), .1f, .85f); }
		if (kind == Kind::Chaser) { s.x = -17.f; s.u = u; s.size = 1.1f; }
		if (kind == Kind::Meg) { s.size = 3.1f; s.h = -9.f; s.x = 125.f; s.u = high ? .88f : .1f; }
		surf(s.x, s.u, s.p, s.n, s.up);
		sharks.push_back(s); return true;
	}

	void Sim::direct(float dt)
	{
		setTime += dt; spawnTime -= dt;
		if (setTime > 34.f && !megOut)
		{
			megOut = true; spawnTime = 7.f; const bool high = set % 2 == 0; spawn(Kind::Meg, high);
			onToast(high ? "Megalodon up high. Drop!" : "Megalodon below. Climb!", true);
			onEvent(Ev::MegWarn, V3(), V3(0.f, 1.f, 0.f), 1.f);
		}
		if (setTime > 43.f) { setTime = 0.f; megOut = false; set++; onToast("Set " + std::to_string(set) + ". The waves are getting bigger", false); }
		if (spawnTime > 0.f) return;
		static const Kind kinds[5] = { Kind::Cruiser, Kind::Cruiser, Kind::Leaper, Kind::Leaper, Kind::Chaser };
		const Kind kind = set == 1 && setTime < 12.f ? Kind::Cruiser : kinds[dice.below(5)];
		const bool chased = std::any_of(sharks.begin(), sharks.end(), [](const Shark& s) { return s.kind == Kind::Chaser; });
		if (kind != Kind::Chaser || !chased) spawn(kind);
		if (set > 1 && dice.range(0.f, 1.f) < .16f * static_cast<float>(set) && spawn(Kind::Cruiser)) { sharks.back().x = 128.f; sharks.back().u = dice.range(.05f, .9f); }
		spawnTime = std::max(.85f, dice.range(2.8f, 3.8f) - static_cast<float>(set) * .32f);
		if (!spareOn && lives < 3 && dice.range(0.f, 1.f) < .22f) { spareOn = true; spareX = 120.f; spareU = dice.range(.15f, .85f); }
	}

	void Sim::step(float dt)
	{
		time += dt;
		const bool play = mode == Mode::Play, demo = mode == Mode::Menu; const float fset = static_cast<float>(set);
		float sx = play ? clampf(steer, -1.f, 1.f) : 0.f; const float sy = play ? clampf(pump, -1.f, 1.f) : 0.f;
		if (demo) sx = -clampf((.5f + std::sin(time * .6f) * .3f - u) * 4.f, -1.f, 1.f);
		const float up = -sx;
		L += (16.f + std::min(fset - 1.f, 5.f) * 1.7f - L) * dt * .4f;
		speed += (24.f + std::min(fset, 8.f) * 1.4f + sy * 5.f - up * 2.f - speed) * dt * 2.5f; dist += speed * dt;
		if (demo) lead += (17.f + std::sin(time * .25f) * 3.f - lead) * dt;
		else if (play) lead = std::min(37.f, lead + (sy * 8.f - 1.f - fset * .15f - vu * 3.f) * dt);

		vu += (up * (air ? .45f : .85f) - vu) * dt * (air ? 2.5f : 7.f); u += vu * dt; lean += (sx - lean) * dt * 9.f;
		if (u < -.22f) { u = -.22f; vu = std::max(0.f, vu); }
		V3 p, n, t;
		if (u > .97f)
		{
			const bool launch = !air && curlAt(0.f) < .62f && vu > .4f;
			u = .97f; vu = std::min(vu, 0.f);
			if (launch) { air = true; fromLip = true; vh = 15.f; spun = 0.f; vu = -.3f; surf(0.f, u, p, n, t); onEvent(Ev::LipLaunch, p, n, 1.3f); }
		}
		wantJump -= dt;
		if (wantJump > 0.f && !air && play) { wantJump = 0.f; air = true; fromLip = false; vh = 10.5f; spun = 0.f; surf(0.f, u, p, n, t); onEvent(Ev::Jump, p, n, .7f); }
		if (air)
		{
			h += vh * dt; vh -= 23.f * dt;
			const float turn = fromLip ? (std::fabs(sx) > .01f ? sx : 1.f) * 8.f * dt : 0.f; spin += turn; spun += std::fabs(turn);
			if (h <= 0.f)
			{
				h = 0.f; air = false; surf(0.f, u, p, n, t); onEvent(fromLip ? Ev::LipLand : Ev::Land, p, n, fromLip ? 1.5f : 1.f);
				if (play && fromLip) { const int d = std::max(180, static_cast<int>(std::lround(spun / Pi)) * 180); award(d, std::to_string(d) + " air"); }
			}
		}
		else { const float whole = std::round(spin / Tau) * Tau; spin += (whole - spin) * std::min(1.f, dt * 12.f); }

		if (play)
		{
			score += speed * dt * static_cast<float>(mult()) * .5f; safe -= dt; if (lead < 22.f) barrel += dt;
			comboTime -= dt; if (comboTime < 0.f) combo = 0;
			if (lead < 5.f) { safe = 0.f; hurt(Kind::Foam); lead = 20.f; }
			if (mode == Mode::Play) direct(dt);
		}
		for (size_t i = sharks.size(); i-- > 0;) if (stepShark(sharks[i], dt)) sharks.erase(sharks.begin() + static_cast<std::ptrdiff_t>(i));
		if (spareOn)
		{
			spareX -= speed * .8f * dt;
			if (mode == Mode::Play && std::fabs(spareX) < 1.8f && std::fabs(spareU - u) * L < 2.2f) { spareOn = false; lives = std::min(3, lives + 1); award(150, "Fresh board"); }
			else if (spareX < -12.f) spareOn = false;
		}
	}

	bool Sim::stepShark(Shark& s, float dt)
	{
		s.t += dt; const float oldH = s.h; const bool meg = s.kind == Kind::Meg;
		if (s.kind == Kind::Cruiser)
		{
			s.x -= (speed * .62f + 3.f) * dt;
			if (s.x > 15.f && s.x < 60.f) s.u += clampf((u - s.u) * 3.f, -1.f, 1.f) * std::min(.6f, .24f + static_cast<float>(set) * .06f) * dt;
			s.warn = s.x < 45.f && s.x > 5.f;
			s.h = mix(-.75f, .75f, smooth(13.f, 4.f, s.x) * smooth(-5.f, 0.f, s.x)); s.open = smooth(22.f, 9.f, s.x) * smooth(-4.f, -1.f, s.x);
		}
		else if (s.kind == Kind::Chaser)
		{
			if (s.t < 1.3f) s.x = mix(-17.f, -5.6f, smooth(0.f, 1.3f, s.t));
			else if (s.t < 3.4f) { s.x = -5.6f; s.warn = s.t > 2.3f; }
			else if (s.t < 4.1f)
			{
				if (!s.locked) { s.locked = true; onEvent(Ev::Lunge, s.p, s.n, 1.f); }
				const float k = std::sin((s.t - 3.4f) / .7f * Pi); s.x = mix(-5.6f, -.6f, k); s.h = mix(-.75f, .5f, k);
			}
			else { s.x -= 11.f * dt; s.warn = false; }
			if (s.t < 3.35f) s.u += clampf((u - s.u) * 4.f, -.8f, .8f) * dt;
			s.open = smooth(2.3f, 3.4f, s.t) * smooth(4.3f, 3.9f, s.t);
		}
		else
		{
			const float v = speed * .8f, T = meg ? 1.1f : .75f; s.x -= v * dt; const float left = s.x / v; s.warn = s.x < (meg ? 120.f : 75.f) && left > T;
			const float k = clampf((T - left) / (T * 2.f), 0.f, 1.f); s.h = mix(meg ? -9.f : -3.f, meg ? 3.5f : 1.7f, std::sin(k * Pi));
			s.open = smooth(0.f, .25f, k) * smooth(1.f, .7f, k);
			if (k > 0.f && !s.broke) { s.broke = true; surf(s.x, s.u, s.p, s.n, s.up); onEvent(meg ? Ev::MegBreach : Ev::Breach, s.p, s.n, meg ? 3.2f : 1.8f); }
		}
		s.climb = clampf((s.h - oldH) / std::max(dt, .001f), -14.f, 14.f);
		const float side = std::fabs(s.u - u) * L, reach = meg ? 5.6f : 1.75f * s.size, len = meg ? 5.f : s.kind == Kind::Chaser ? 2.6f : 2.5f;
		if (std::fabs(s.x) < len + 1.5f) s.closest = std::min(s.closest, side);
		if (mode == Mode::Play && !s.done && std::fabs(s.x) < len && side < reach && (s.kind != Kind::Chaser || s.locked) && s.h > -1.4f)
		{
			if (air && h > s.h + .75f && !meg)
			{
				if (vh < 0.f && h < s.h + 2.f) { s.done = s.stomped = true; vh = 10.5f; stomps++; onEvent(Ev::Stomp, s.p, s.n, 1.6f); award(400, "Shark stomp"); }
			}
			else if (h < s.h + 1.6f * s.size && safe <= 0.f) { s.done = true; hurt(s.kind); }
		}
		if (s.stomped) { s.sink += dt; s.h -= s.sink * 9.f; }
		if (!s.done && mode == Mode::Play && (s.kind == Kind::Chaser ? s.t > 4.15f : s.x < -4.f))
		{
			s.done = true;
			if (meg) award(1500, "Escaped the megalodon");
			else if (s.closest < 4.2f) { const bool hair = s.closest < 2.6f; if (hair) onEvent(Ev::NearMiss, s.p, s.n, 1.f); award(100, hair ? "By a toenail" : "Close call"); }
		}
		surf(s.x, s.u, s.p, s.n, s.up);
		return s.x < -24.f || s.t > 14.f || (s.kind == Kind::Chaser && s.t > 5.6f);
	}
}
