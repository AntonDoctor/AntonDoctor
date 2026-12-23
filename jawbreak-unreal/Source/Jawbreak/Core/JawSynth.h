// Every sound is made here, so the project has no audio files.
#pragma once
#include "JawSim.h"
#include <cstdint>

namespace jaw
{
	class Synth
	{
	public:
		static constexpr int Rate = 44100;
		enum Clip { Splash, Jump, Bite, Score, Meg, Beat, Carve, Whoosh, Spit, Clips };
		Synth();
		void play(Clip c, float volume);
		void tick(const Sim& s, float dt); // roar of the wave and the heartbeat when a shark closes in
		void render(int16_t* out, int count);
		bool muted = false;
	private:
		struct Voice { int clip = 0; size_t at = 0; float volume = 0.f; };
		std::vector<float> clips[Clips]; std::vector<Voice> voices; std::minstd_rand gen{1};
		float roar = 0.f, roarGoal = .3f, cutoff = 300.f, l1 = 0.f, l2 = 0.f, beatTime = 0.f, master = 1.f;
		float hiss() { return static_cast<float>(gen()) / static_cast<float>(gen.max()) * 2.f - 1.f; }
	};
}
