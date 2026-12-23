// The breaking wave: a grid reshaped every frame, plus what the water material needs to know.
#pragma once
#include "JawSim.h"

namespace jaw
{
	class Wave
	{
	public:
		static constexpr int NX = 150, Flat = 22, Face = 28, Lip = 28, Fall = 8, NU = Flat + Face + Lip + Fall;
		static constexpr float Wrap = 210.f; // every texture tile size divides this, so scrolling never jumps
		struct Tip { V3 p; float curl = 0.f, land = 0.f; };
		struct Data { float u, foam, curl, wake; };
		struct Ring { V3 p; float age = 0.f, size = 0.f; };
		static constexpr int Rings = 4;

		std::vector<V3> P, N; std::vector<Data> D; std::vector<int> I; // counter clockwise from above
		std::vector<Tip> tips; Ring rings[Rings];

		Wave();
		void splash(const V3& p, float size);
		void tick(const Sim& s, float dt);
	private:
		static constexpr float TrackStep = .35f;
		float xs[NX], track[64], trackDist = 0.f; int ringNext = 0;
		void build(const Sim& s);
	};
}
