#include "JawSynth.h"

namespace jaw
{
	static float fade(float t, float len) { return std::min(1.f, t * 80.f) * (1.f - t / len) * (1.f - t / len); }

	Synth::Synth()
	{
		const auto make = [this](Clip c, float len, const std::function<float(float)>& f) {
			const int n = static_cast<int>(len * static_cast<float>(Rate)); clips[c].resize(static_cast<size_t>(n));
			for (int i = 0; i < n; i++) clips[c][static_cast<size_t>(i)] = clampf(f(static_cast<float>(i) / static_cast<float>(Rate)), -1.f, 1.f); };
		const auto spray = [&](Clip c, float freq, float len, float vol) { // noise through a falling band filter
			float low = 0.f, band = 0.f;
			make(c, len, [&](float t) { const float f = 2.f * std::sin(Pi * freq * std::pow(.3f, t / len) / static_cast<float>(Rate)); low += f * band; const float high = hiss() - low - 1.1f * band; band += f * high; return band * vol * 2.f * fade(t, len); }); };
		spray(Splash, 1400.f, .8f, .8f); spray(Carve, 2600.f, .45f, .5f); spray(Whoosh, 700.f, .5f, .7f); spray(Spit, 900.f, 1.4f, 1.f);
		float phase = 0.f; const auto osc = [&phase](float f) { phase = std::fmod(phase + f / static_cast<float>(Rate), 1.f); return std::sin(phase * Tau); };
		const auto sign = [](float v) { return v < 0.f ? -1.f : 1.f; };
		make(Jump, .25f, [&](float t) { return osc(mix(240.f, 520.f, t / .25f)) * .3f * fade(t, .25f) + hiss() * .2f * fade(t, .25f); });
		make(Bite, .45f, [&](float t) { return (sign(osc(mix(150.f, 35.f, t / .45f))) * .5f + hiss() * .7f * std::exp(-t * 14.f)) * fade(t, .45f); });
		make(Score, .34f, [&](float t) { static const float notes[3] = { 523.f, 659.f, 784.f }; return osc(notes[std::min(2, static_cast<int>(t / .06f))]) * .35f * fade(t, .34f); });
		make(Meg, 1.8f, [&](float t) { return (sign(osc(mix(70.f, 28.f, t / 1.8f))) * .35f + std::sin(t * 41.f * Tau) * .3f + hiss() * .25f) * fade(t, 1.8f); });
		make(Beat, .4f, [&](float t) { return std::sin(t * 50.f * Tau) * (std::exp(-t * 22.f) + (t > .17f ? .8f * std::exp(-(t - .17f) * 22.f) : 0.f)); });
	}

	void Synth::play(Clip c, float volume) { if (voices.size() < 24) voices.push_back(Voice{ c, 0, volume }); }

	void Synth::tick(const Sim& s, float dt)
	{
		const float curl = s.curlAt(0.f); cutoff = mix(300.f, 1100.f, curl); roarGoal = s.mode == Mode::Pause ? 0.f : mix(.25f, .6f, curl);
		float close = 99.f; if (s.mode == Mode::Play) for (const Shark& k : s.sharks) if (!k.done) close = std::min(close, k.kind == Kind::Chaser ? 12.f : std::fabs(k.x));
		beatTime -= dt; if (beatTime < 0.f && close < 80.f) { play(Beat, mix(1.f, .3f, close / 80.f)); beatTime = mix(.42f, 1.1f, close / 80.f); }
	}

	void Synth::render(int16_t* out, int count)
	{
		const float a = 1.f - std::exp(-Tau * cutoff / static_cast<float>(Rate));
		for (int i = 0; i < count; i++)
		{
			roar += (roarGoal - roar) * .0004f; master += ((muted ? 0.f : 1.f) - master) * .002f;
			l1 += (hiss() - l1) * a; l2 += (l1 - l2) * a; float v = l2 * roar * 2.2f;
			for (Voice& q : voices) if (q.at < clips[q.clip].size()) v += clips[q.clip][q.at++] * q.volume;
			out[i] = static_cast<int16_t>(std::tanh(v * .8f * master) * 32000.f); // soft limit so that big moments never crackle
		}
		voices.erase(std::remove_if(voices.begin(), voices.end(), [this](const Voice& q) { return q.at >= clips[q.clip].size(); }), voices.end());
	}
}
