using System;
using System.Collections.Generic;
using UnityEngine;
using static Jawbreak.K;

namespace Jawbreak
{
    public enum Mode { Menu, Play, Pause, Dead }
    public enum Kind { Cruiser, Leaper, Chaser, Meg, Foam }
    public enum Ev { Jump, LipLaunch, Land, LipLand, Breach, MegBreach, MegWarn, Stomp, NearMiss, Hurt, Award, Lunge }

    public class Shark
    {
        public Kind kind;
        public float x = 115f, u, h = -.75f, size = 1f, t, open, near = 99f, phase, sink, climb;
        public bool done, warn, broke, locked, stomped;
        public Vector3 p, n, up; // point on the water, water normal, direction up the face

        /// <summary>+1 when it swims with the surfer, -1 when it comes head on.</summary>
        public int Dir { get { return kind == Kind.Chaser ? 1 : -1; } }
    }

    /// <summary>The whole game without any graphics. The surfer stays at x = 0 and the water streams past.
    /// u is the position on the wave face: 0 = trough, 1 = lip, below 0 = flat water.</summary>
    public class Sim
    {
        public const int MaxSharks = 8;

        public Mode mode = Mode.Menu;
        public float time, dist, L = 16f, u = .45f, vu, h, vh, spin, spun, lead = 22f, speed = 24f;
        public float score, comboTime, setTime, safe, spawnTime = 3f, barrel, lean, deadTime;
        public int lives = 3, combo, set = 1, stomps;
        public bool air, fromLip, megOut;
        public Kind cause = Kind.Cruiser;
        public float steer, pump;     // input, -1..1
        public float wantJump;        // seconds a jump press stays valid
        public readonly List<Shark> sharks = new List<Shark>();
        public bool spareOn; public float spareX, spareU;

        public Action<Ev, Vector3, Vector3, float> onEvent = delegate { };
        public Action<string, bool> onToast = delegate { };

        readonly System.Random rng = new System.Random();
        float R(float a, float b) { return a + (float)rng.NextDouble() * (b - a); }

        // ---------- wave shape ----------
        public float CurlAt(float x) { return 1f - Smooth(6f, 36f, x + lead); }
        public static float SizeAt(float x) { return Mix(1f, .3f, Smooth(45f, 230f, x)); }
        public static float BendAt(float x) { return x > 0f ? .0011f * x * x : 0f; }
        public static float AngleAt(float curl) { return Mix(1.22f, 1.72f, curl); }

        public void Surf(float x, float at, out Vector3 p, out Vector3 n, out Vector3 up)
        {
            if (at <= 0f) { p = V(x, 0f, -at * L + BendAt(x)); n = Vector3.up; up = V(0f, 0f, -1f); return; }
            float A = AngleAt(CurlAt(x)), r = L * SizeAt(x) / A, s = Mathf.Sin(A * at), c = Mathf.Cos(A * at);
            p = V(x, r * (1f - c), -r * s + BendAt(x)); n = V(0f, c, s); up = V(0f, s, -c);
        }

        public int Mult { get { return (lead < 11f ? 5 : lead < 16f ? 3 : lead < 22f ? 2 : 1) + combo; } }
        public int Feet { get { return Mathf.RoundToInt(L * .8f * 3.28f / 5f) * 5; } }

        public void Begin()
        {
            sharks.Clear(); spareOn = false;
            mode = Mode.Play; L = 16f; u = .5f; vu = h = vh = spin = spun = 0f; air = false; lead = 24f; lives = 3; score = 0f; combo = 0;
            set = 1; setTime = 0f; safe = 1f; spawnTime = 1.2f; stomps = 0; barrel = 0f; megOut = false; deadTime = 0f; wantJump = 0f;
            onToast("Ride", false);
        }

        void Award(int points, string text)
        {
            combo = Mathf.Min(combo + 1, 9); comboTime = 5f;
            int p = points * Mult; score += p;
            onToast(text + " +" + p.ToString("N0"), false);
            onEvent(Ev.Award, Vector3.zero, Vector3.up, 1f);
        }

        void Hurt(Kind by)
        {
            if (mode != Mode.Play || safe > 0f) return;
            lives--; safe = 2f; combo = 0; cause = by;
            Vector3 p, n, t; Surf(0f, u, out p, out n, out t);
            onEvent(Ev.Hurt, p + n * h, Vector3.up, 1.7f);
            if (lives <= 0) { mode = Mode.Dead; deadTime = 0f; return; }
            string[] words = { "Chomp", "Board bitten", "That was your fin" };
            onToast(by == Kind.Foam ? "Foam ball got you" : words[rng.Next(words.Length)], true);
        }

        public Shark Spawn(Kind kind, bool high = false)
        {
            if (sharks.Count >= MaxSharks) return null;
            var s = new Shark { kind = kind, u = Clamp(u + R(-.35f, .35f), .05f, .9f), size = R(1f, 1.25f), phase = R(0f, 6f) };
            if (kind == Kind.Leaper) { s.h = -3f; s.u = Clamp(u + R(-.12f, .12f), .1f, .85f); }
            if (kind == Kind.Chaser) { s.x = -17f; s.u = u; s.size = 1.1f; }
            if (kind == Kind.Meg) { s.size = 3.1f; s.h = -9f; s.x = 125f; s.u = high ? .88f : .1f; }
            Surf(s.x, s.u, out s.p, out s.n, out s.up);
            sharks.Add(s); return s;
        }

        void Direct(float dt)
        {
            setTime += dt; spawnTime -= dt;
            if (setTime > 34f && !megOut)
            {
                megOut = true; spawnTime = 7f; bool high = set % 2 == 0; Spawn(Kind.Meg, high);
                onToast(high ? "Megalodon up high. Drop!" : "Megalodon below. Climb!", true);
                onEvent(Ev.MegWarn, Vector3.zero, Vector3.up, 1f);
            }
            if (setTime > 43f) { setTime = 0f; megOut = false; set++; onToast("Set " + set + ". The waves are getting bigger", false); }
            if (spawnTime > 0f) return;
            Kind[] mix = { Kind.Cruiser, Kind.Cruiser, Kind.Leaper, Kind.Leaper, Kind.Chaser };
            Kind kind = set == 1 && setTime < 12f ? Kind.Cruiser : mix[rng.Next(mix.Length)];
            if (kind != Kind.Chaser || !sharks.Exists(s => s.kind == Kind.Chaser)) Spawn(kind);
            if (set > 1 && rng.NextDouble() < .16 * set) { var e = Spawn(Kind.Cruiser); if (e != null) { e.x = 128f; e.u = R(.05f, .9f); } }
            spawnTime = Mathf.Max(.85f, R(2.8f, 3.8f) - set * .32f);
            if (!spareOn && lives < 3 && rng.NextDouble() < .22) { spareOn = true; spareX = 120f; spareU = R(.15f, .85f); }
        }

        public void Step(float dt)
        {
            time += dt;
            bool play = mode == Mode.Play, demo = mode == Mode.Menu;
            float sx = play ? Clamp(steer, -1f, 1f) : 0f, sy = play ? Clamp(pump, -1f, 1f) : 0f;
            if (demo) sx = -Clamp((.5f + Mathf.Sin(time * .6f) * .3f - u) * 4f, -1f, 1f);
            float climb = -sx;
            L += (16f + Mathf.Min(set - 1, 5) * 1.7f - L) * dt * .4f;
            speed += (24f + Mathf.Min(set, 8) * 1.4f + sy * 5f - climb * 2f - speed) * dt * 2.5f; dist += speed * dt;
            if (demo) lead += (17f + Mathf.Sin(time * .25f) * 3f - lead) * dt;
            else if (play) lead = Mathf.Min(37f, lead + (sy * 8f - 1f - set * .15f - vu * 3f) * dt);

            vu += (climb * (air ? .45f : .85f) - vu) * dt * (air ? 2.5f : 7f); u += vu * dt; lean += (sx - lean) * dt * 9f;
            if (u < -.22f) { u = -.22f; vu = Mathf.Max(0f, vu); }
            Vector3 p, n, t;
            if (u > .97f)
            {
                bool launch = !air && CurlAt(0f) < .62f && vu > .4f;
                u = .97f; vu = Mathf.Min(vu, 0f);
                if (launch) { air = true; fromLip = true; vh = 15f; spun = 0f; vu = -.3f; Surf(0f, u, out p, out n, out t); onEvent(Ev.LipLaunch, p, n, 1.3f); }
            }
            wantJump -= dt;
            if (wantJump > 0f && !air && play) { wantJump = 0f; air = true; fromLip = false; vh = 10.5f; spun = 0f; Surf(0f, u, out p, out n, out t); onEvent(Ev.Jump, p, n, .7f); }
            if (air)
            {
                h += vh * dt; vh -= 23f * dt;
                float turn = fromLip ? (Mathf.Abs(sx) > .01f ? sx : 1f) * 8f * dt : 0f; spin += turn; spun += Mathf.Abs(turn);
                if (h <= 0f)
                {
                    h = 0f; air = false; Surf(0f, u, out p, out n, out t); onEvent(fromLip ? Ev.LipLand : Ev.Land, p, n, fromLip ? 1.5f : 1f);
                    if (play && fromLip) { int d = Mathf.Max(180, Mathf.RoundToInt(spun / Mathf.PI) * 180); Award(d, d + " air"); }
                }
            }
            else { float whole = Mathf.Round(spin / Tau) * Tau; spin += (whole - spin) * Mathf.Min(1f, dt * 12f); }

            if (play)
            {
                score += speed * dt * Mult * .5f; safe -= dt; if (lead < 22f) barrel += dt;
                comboTime -= dt; if (comboTime < 0f) combo = 0;
                if (lead < 5f) { safe = 0f; Hurt(Kind.Foam); lead = 20f; }
                if (mode == Mode.Play) Direct(dt);
            }
            for (int i = sharks.Count - 1; i >= 0; i--) if (StepShark(sharks[i], dt)) sharks.RemoveAt(i);
            if (spareOn)
            {
                spareX -= speed * .8f * dt;
                if (mode == Mode.Play && Mathf.Abs(spareX) < 1.8f && Mathf.Abs(spareU - u) * L < 2.2f) { spareOn = false; lives = Mathf.Min(3, lives + 1); Award(150, "Fresh board"); }
                else if (spareX < -12f) spareOn = false;
            }
        }

        /// <summary>Returns true when the shark has left.</summary>
        bool StepShark(Shark s, float dt)
        {
            s.t += dt; float oldH = s.h; bool meg = s.kind == Kind.Meg;
            if (s.kind == Kind.Cruiser)
            {
                s.x -= (speed * .62f + 3f) * dt;
                if (s.x > 15f && s.x < 60f) s.u += Clamp((u - s.u) * 3f, -1f, 1f) * Mathf.Min(.6f, .24f + set * .06f) * dt;
                s.warn = s.x < 45f && s.x > 5f;
                s.h = Mix(-.75f, .75f, Smooth(13f, 4f, s.x) * Smooth(-5f, 0f, s.x)); s.open = Smooth(22f, 9f, s.x) * Smooth(-4f, -1f, s.x);
            }
            else if (s.kind == Kind.Chaser)
            {
                if (s.t < 1.3f) s.x = Mix(-17f, -5.6f, Smooth(0f, 1.3f, s.t));
                else if (s.t < 3.4f) { s.x = -5.6f; s.warn = s.t > 2.3f; }
                else if (s.t < 4.1f)
                {
                    if (!s.locked) { s.locked = true; onEvent(Ev.Lunge, s.p, s.n, 1f); }
                    float k = Mathf.Sin((s.t - 3.4f) / .7f * Mathf.PI); s.x = Mix(-5.6f, -.6f, k); s.h = Mix(-.75f, .5f, k);
                }
                else { s.x -= 11f * dt; s.warn = false; }
                if (s.t < 3.35f) s.u += Clamp((u - s.u) * 4f, -.8f, .8f) * dt;
                s.open = Smooth(2.3f, 3.4f, s.t) * Smooth(4.3f, 3.9f, s.t);
            }
            else
            {
                float v = speed * .8f, T = meg ? 1.1f : .75f; s.x -= v * dt; float left = s.x / v; s.warn = s.x < (meg ? 120f : 75f) && left > T;
                float k = Clamp((T - left) / (T * 2f), 0f, 1f); s.h = Mix(meg ? -9f : -3f, meg ? 3.5f : 1.7f, Mathf.Sin(k * Mathf.PI));
                s.open = Smooth(0f, .25f, k) * Smooth(1f, .7f, k);
                if (k > 0f && !s.broke) { s.broke = true; Surf(s.x, s.u, out s.p, out s.n, out s.up); onEvent(meg ? Ev.MegBreach : Ev.Breach, s.p, s.n, meg ? 3.2f : 1.8f); }
            }
            s.climb = Clamp((s.h - oldH) / Mathf.Max(dt, .001f), -14f, 14f);
            float side = Mathf.Abs(s.u - u) * L, reach = meg ? 5.6f : 1.75f * s.size, len = meg ? 5f : s.kind == Kind.Chaser ? 2.6f : 2.5f;
            if (Mathf.Abs(s.x) < len + 1.5f) s.near = Mathf.Min(s.near, side);
            if (mode == Mode.Play && !s.done && Mathf.Abs(s.x) < len && side < reach && (s.kind != Kind.Chaser || s.locked) && s.h > -1.4f)
            {
                if (air && h > s.h + .75f && !meg)
                {
                    if (vh < 0f && h < s.h + 2f) { s.done = s.stomped = true; vh = 10.5f; stomps++; onEvent(Ev.Stomp, s.p, s.n, 1.6f); Award(400, "Shark stomp"); }
                }
                else if (h < s.h + 1.6f * s.size && safe <= 0f) { s.done = true; Hurt(s.kind); }
            }
            if (s.stomped) { s.sink += dt; s.h -= s.sink * 9f; }
            if (!s.done && mode == Mode.Play && (s.kind == Kind.Chaser ? s.t > 4.15f : s.x < -4f))
            {
                s.done = true;
                if (meg) Award(1500, "Escaped the megalodon");
                else if (s.near < 4.2f) { bool close = s.near < 2.6f; if (close) onEvent(Ev.NearMiss, s.p, s.n, 1f); Award(100, close ? "By a toenail" : "Close call"); }
            }
            Surf(s.x, s.u, out s.p, out s.n, out s.up);
            return s.x < -24f || s.t > 14f || (s.kind == Kind.Chaser && s.t > 5.6f);
        }
    }
}
