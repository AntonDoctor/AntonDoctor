// Spray, splashes, the sheet of water off the rail, and the feelings that drive camera and lens.
#pragma once
#include "JawSynth.h"
#include "JawWave.h"

namespace jaw
{
	class Spray
	{
	public:
		static constexpr int Max = 3200;                 // particles, four corners each
		static constexpr int SN = 40, SR = 7;            // sheet grid
		struct Corner { V3 p, color; float u, v, r1, r2, drop, alpha; };
		struct SheetPoint { V3 p; float along, up, age, strength; };
		std::vector<Corner> corners; std::vector<SheetPoint> sheet; std::vector<int> cornerIndex, sheetIndex;
		float wet = 0.f, slow = 0.f, rush = 0.f, tube = 0.f, flash = 0.f, shake = 0.f, bitten = 0.f;

		Spray(Wave& w, Synth& s);
		void on(Ev e, const V3& p, const V3& n, float size, const V3& surfer);
		void reset() { wet = .4f; slow = rush = tube = flash = shake = bitten = 0.f; }
		void tick(const Sim& s, float dt, const V3& surfer);
		void face(const V3& eye, const V3& right, const V3& up); // turn the particles toward the camera
	private:
		struct Dot { V3 p, v, color; float size = 0.f, spin = 0.f, life = 0.f, age = 1.f, r1 = 0.f, r2 = 0.f; bool drop = false; };
		struct Node { V3 p, v; float k = 0.f, t = 9.f; };
		Wave& wave; Synth& synth; Dice dice;
		std::vector<Dot> dots; int next = 0; float speed = 24.f, carved = 0.f;
		Node nodes[SN]; int first = 0, nodeId = 0; float nodeTime = 0.f;
		float R(float a, float b) { return dice.range(a, b); }
		int count(float perSecond, float dt) { const float n = perSecond * dt; const int k = static_cast<int>(n); return k + (R(0.f, 1.f) < n - static_cast<float>(k) ? 1 : 0); }
		void emit(const V3& p, const V3& v, float size, float life, bool drop, bool blood = false);
		void mist(const V3& p, const V3& v, float size, float life) { emit(p, v, size, life, false); }
		void drip(const V3& p, const V3& v, float life) { emit(p, v, R(.035f, .11f), life, true); }
		void burst(const V3& p, int n, const V3& dir, float force, float size, bool blood = false);
		void crown(const V3& p, const V3& n, float size);
		void throwSheet(const Sim& s, float dt, const V3& p, const V3& n, const V3& t, float side, float k);
	};
}
