using System;
using UnityEngine;
using static Jawbreak.K;

namespace Jawbreak
{
    /// <summary>All sound is synthesised at start, so the project has no audio files.</summary>
    public class Sound
    {
        const int Rate = 44100;
        public readonly AudioClip splash, jump, bite, score, meg, beat, carve, whoosh, spit;
        readonly AudioSource one, roar; readonly AudioLowPassFilter filter;
        readonly System.Random rng = new System.Random(1);
        float beatTime;

        public Sound(GameObject host)
        {
            one = host.AddComponent<AudioSource>(); one.playOnAwake = false; one.spatialBlend = 0f;
            var loop = new GameObject("Wave roar"); loop.transform.SetParent(host.transform, false);
            roar = loop.AddComponent<AudioSource>(); filter = loop.AddComponent<AudioLowPassFilter>(); filter.cutoffFrequency = 300f;
            roar.clip = Clip("Roar", 4f, t => Noise(1f) * Mathf.Min(1f, Mathf.Min(t, 4f - t) * 40f)); roar.loop = true; roar.spatialBlend = 0f; roar.volume = .3f; roar.Play();
            splash = Hiss("Splash", 1400f, .8f, .8f); carve = Hiss("Carve", 2600f, .45f, .5f); whoosh = Hiss("Whoosh", 700f, .5f, .7f); spit = Hiss("Spit", 900f, 1.4f, 1f);
            float ph = 0f; Func<float, float> osc = f => { ph += f / Rate; return Mathf.Sin(ph * Tau); };
            jump = Clip("Jump", .25f, t => osc(Mix(240f, 520f, t / .25f)) * .3f * Fade(t, .25f) + Noise(.2f) * Fade(t, .25f));
            bite = Clip("Bite", .45f, t => (Mathf.Sign(osc(Mix(150f, 35f, t / .45f))) * .5f + Noise(.7f) * Mathf.Exp(-t * 14f)) * Fade(t, .45f));
            float[] notes = { 523f, 659f, 784f }; score = Clip("Score", .34f, t => osc(notes[Mathf.Min(2, (int)(t / .06f))]) * .35f * Fade(t, .34f));
            meg = Clip("Megalodon", 1.8f, t => (Mathf.Sign(osc(Mix(70f, 28f, t / 1.8f))) * .35f + osc(41f) * .3f + Noise(.25f)) * Fade(t, 1.8f));
            beat = Clip("Heartbeat", .4f, t => osc(50f) * (Mathf.Exp(-t * 22f) + (t > .17f ? .8f * Mathf.Exp(-(t - .17f) * 22f) : 0f)));
        }

        float Noise(float v) { return ((float)rng.NextDouble() * 2f - 1f) * v; }
        static float Fade(float t, float len) { return Mathf.Min(1f, t * 80f) * (1f - t / len) * (1f - t / len); }

        AudioClip Clip(string name, float len, Func<float, float> f)
        {
            int n = (int)(len * Rate); var d = new float[n]; for (int i = 0; i < n; i++) d[i] = Clamp(f((float)i / Rate), -1f, 1f);
            var c = AudioClip.Create(name, n, 1, Rate, false); c.SetData(d, 0); return c;
        }

        AudioClip Hiss(string name, float freq, float len, float vol) // noise through a falling band filter
        {
            float low = 0f, band = 0f;
            return Clip(name, len, t => { float f = 2f * Mathf.Sin(Mathf.PI * freq * Mathf.Pow(.3f, t / len) / Rate); low += f * band; float high = Noise(1f) - low - 1.1f * band; band += f * high; return band * vol * 2f * Fade(t, len); });
        }

        public void Play(AudioClip c, float v) { one.PlayOneShot(c, v); }

        public void Tick(Sim s, float dt)
        {
            float curl = s.CurlAt(0f); filter.cutoffFrequency = Mix(300f, 1100f, curl); roar.volume = s.mode == Mode.Pause ? 0f : Mix(.25f, .6f, curl);
            float near = 99f; if (s.mode == Mode.Play) foreach (Shark k in s.sharks) if (!k.done) near = Mathf.Min(near, k.kind == Kind.Chaser ? 12f : Mathf.Abs(k.x));
            beatTime -= dt; if (beatTime < 0f && near < 80f) { Play(beat, Mix(1f, .3f, near / 80f)); beatTime = Mix(.42f, 1.1f, near / 80f); }
        }
    }
}
