// The rules of the game. The surfer stays at x = 0 and the water streams past.
// "u" is a place on the wave face: 0 = trough, 1 = lip, below 0 = flat water.
#pragma once
#include "JawMath.h"
#include <functional>
#include <string>
#include <vector>

namespace jaw
{
	enum class Mode { Menu, Play, Pause, Dead };
	enum class Kind { Cruiser, Leaper, Chaser, Meg, Foam };
	enum class Ev { Jump, LipLaunch, Land, LipLand, Breach, MegBreach, MegWarn, Stomp, NearMiss, Hurt, Award, Lunge };

	struct Shark
	{
		Kind kind = Kind::Cruiser;
		int id = 0;
		float x = 115.f, u = 0.f, h = -.75f, size = 1.f, t = 0.f, open = 0.f, closest = 99.f, phase = 0.f, sink = 0.f, climb = 0.f;
		bool done = false, warn = false, broke = false, locked = false, stomped = false;
		V3 p, n, up;
		float dir() const { return kind == Kind::Chaser ? 1.f : -1.f; }
		V3 body() const { return p + n * (h * (kind == Kind::Meg ? 1.f : size)); }
	};

	class Sim
	{
	public:
		static constexpr int MaxSharks = 8;

		Mode mode = Mode::Menu;
		float time = 0.f, dist = 0.f, L = 16.f, u = .45f, vu = 0.f, h = 0.f, vh = 0.f, spin = 0.f, spun = 0.f, lead = 22.f, speed = 24.f;
		float score = 0.f, comboTime = 0.f, setTime = 0.f, safe = 0.f, spawnTime = 3.f, barrel = 0.f, lean = 0.f, deadTime = 0.f;
		int lives = 3, combo = 0, set = 1, stomps = 0;
		bool air = false, fromLip = false, megOut = false;
		Kind cause = Kind::Cruiser;
		float steer = 0.f, pump = 0.f; // input, -1..1
		float wantJump = 0.f;          // seconds a jump press stays valid
		std::vector<Shark> sharks;
		bool spareOn = false; float spareX = 0.f, spareU = 0.f;
		Dice dice;

		std::function<void(Ev, V3, V3, float)> onEvent = [](Ev, V3, V3, float) {};
		std::function<void(const std::string&, bool)> onToast = [](const std::string&, bool) {};

		float curlAt(float x) const { return 1.f - smooth(6.f, 36.f, x + lead); }
		static float sizeAt(float x) { return mix(1.f, .3f, smooth(45.f, 230.f, x)); }
		static float bendAt(float x) { return x > 0.f ? .0011f * x * x : 0.f; }
		static float angleAt(float curl) { return mix(1.22f, 1.72f, curl); }
		void surf(float x, float at, V3& p, V3& n, V3& up) const;

		int mult() const { return (lead < 11.f ? 5 : lead < 16.f ? 3 : lead < 22.f ? 2 : 1) + combo; }
		int feet() const { return static_cast<int>(std::lround(L * .8f * 3.28f / 5.f)) * 5; }

		void begin();
		void step(float dt);
		bool spawn(Kind kind, bool high = false);

	private:
		int nextId = 0;
		void award(int points, const std::string& text);
		void hurt(Kind by);
		void direct(float dt);
		bool stepShark(Shark& s, float dt); // true when the shark has left
	};
}
