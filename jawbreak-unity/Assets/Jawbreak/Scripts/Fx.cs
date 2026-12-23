using UnityEngine;
using static Jawbreak.K;

namespace Jawbreak
{
    /// <summary>Spray, water sheets, splash rings and the feelings that drive the camera and film pass.</summary>
    public class Fx
    {
        public float wet, slow, rush, tube, flash, shake, hurt;
        readonly ParticleSystem mist, drops;
        readonly Water water; readonly Sound sound;
        float carved;

        // thin sheet of water thrown off the rail
        struct Node { public Vector3 p, v; public float k, t; }
        const int SN = 40, SR = 7;
        readonly Node[] nodes = new Node[SN]; int first; float nodeTime; int nodeId;
        readonly Vector3[] sheetPos = new Vector3[SN * SR]; readonly Vector4[] sheetDat = new Vector4[SN * SR];
        readonly Mesh sheet = new Mesh { name = "Spray sheet" };

        public Fx(Transform parent, Water w, Sound s, Material mistMat, Material dropMat, Material sheetMat)
        {
            water = w; sound = s;
            mist = MakeSystem("Mist", parent, mistMat, 2600, .55f, false); drops = MakeSystem("Drops", parent, dropMat, 3000, 1.4f, true);
            for (int i = 0; i < SN; i++) nodes[i].t = 9f;
            var tri = new int[(SN - 1) * (SR - 1) * 6]; int k = 0;
            for (int i = 0; i < SN - 1; i++) for (int j = 0; j < SR - 1; j++) { int a = i * SR + j, b = a + SR; tri[k++] = a; tri[k++] = b; tri[k++] = a + 1; tri[k++] = b; tri[k++] = b + 1; tri[k++] = a + 1; }
            sheet.MarkDynamic(); sheet.vertices = sheetPos; sheet.SetUVs(0, sheetDat); sheet.triangles = tri;
            Game.Piece("Spray sheet", parent, sheet, sheetMat, false);
        }

        static ParticleSystem MakeSystem(string name, Transform parent, Material m, int max, float gravity, bool streak)
        {
            var go = new GameObject(name); go.transform.SetParent(parent, false);
            var ps = go.AddComponent<ParticleSystem>(); ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main; main.simulationSpace = ParticleSystemSimulationSpace.World; main.maxParticles = max; main.gravityModifier = gravity; main.playOnAwake = false; main.loop = true;
            var em = ps.emission; em.enabled = false; var sh = ps.shape; sh.enabled = false;
            var col = ps.colorOverLifetime; col.enabled = true;
            var g = new Gradient(); g.SetKeys(new[] { new GradientColorKey(Color.white, 0f), new GradientColorKey(Color.white, 1f) }, new[] { new GradientAlphaKey(1f, 0f), new GradientAlphaKey(.75f, .3f), new GradientAlphaKey(0f, 1f) });
            col.color = new ParticleSystem.MinMaxGradient(g);
            if (!streak) { var size = ps.sizeOverLifetime; size.enabled = true; size.size = new ParticleSystem.MinMaxCurve(1f, AnimationCurve.Linear(0f, .7f, 1f, 1.7f)); }
            var r = go.GetComponent<ParticleSystemRenderer>(); r.sharedMaterial = m; r.maxParticleSize = .4f; r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off; r.receiveShadows = false;
            if (streak) { r.renderMode = ParticleSystemRenderMode.Stretch; r.velocityScale = .010f; r.lengthScale = 1.1f; }
            r.SetActiveVertexStreams(new System.Collections.Generic.List<ParticleSystemVertexStream> { ParticleSystemVertexStream.Position, ParticleSystemVertexStream.Color, ParticleSystemVertexStream.UV, ParticleSystemVertexStream.StableRandomXY });
            ps.Play(); return ps;
        }

        void Emit(ParticleSystem ps, Vector3 p, Vector3 v, float size, float life, Color c)
        {
            var e = new ParticleSystem.EmitParams { position = p, velocity = v - Vector3.forward * speed, startSize = size, startLifetime = life, startColor = c, rotation = Rand(0f, 360f), randomSeed = (uint)Random.Range(1, int.MaxValue) };
            ps.Emit(e, 1);
        }
        float speed;
        static readonly Color White = new Color(1f, .98f, .94f, 1f), Blood = new Color(.42f, .02f, .03f, 1f);
        void Mist(Vector3 p, Vector3 v, float size, float life) { Emit(mist, p, v, size, life, White); }
        void Drop(Vector3 p, Vector3 v, float life) { Emit(drops, p, v, Rand(.035f, .11f), life, White); }

        public void Burst(Vector3 p, int n, Vector3 dir, float force, float size, bool blood = false)
        {
            for (int i = 0; i < n; i++)
            {
                float a = Rand(0f, Tau), r = Rand(0f, 1f) * force * .6f, f = Rand(.3f, 1f) * force;
                Vector3 at = p + new Vector3(Rand(-.8f, .8f), Rand(-.4f, .4f), Rand(-.8f, .8f)), v = dir * f + new Vector3(Mathf.Sin(a) * r, Rand(0f, .5f) * force, Mathf.Cos(a) * r);
                Emit(mist, at, v, size * Rand(.5f, 1.6f), Rand(.4f, 1.1f), blood ? Blood : White);
                Emit(drops, at, v * 1.2f, Rand(.04f, .12f), Rand(.4f, 1f), blood ? Blood : White);
            }
        }

        /// <summary>Splash that opens like a crown and leaves a ring of foam.</summary>
        public void Crown(Vector3 p, Vector3 n, float size)
        {
            water.Ring(p, size);
            for (int i = 0; i < 60 * size; i++)
            {
                float a = Rand(0f, Tau), o = Rand(2f, 5f) * size, up = Rand(3f, 8f) * size; Vector3 d = new Vector3(Mathf.Sin(a), 0f, Mathf.Cos(a)), v = Vector3.forward * speed * .75f + d * o + n * up + Vector3.up * Rand(0f, 2f);
                if (i % 3 == 0) Mist(p + d * .5f, v, Rand(.4f, .9f) * size, Rand(.5f, 1f)); else Drop(p + d * .5f, v, Rand(.5f, 1f));
            }
        }

        public void On(Ev e, Vector3 p, Vector3 n, float size, Vector3 surfer)
        {
            switch (e)
            {
                case Ev.Jump: Crown(p, n, size); sound.Play(sound.jump, .5f); break;
                case Ev.LipLaunch: Crown(p, n, size); Burst(p, 35, n, 9f, .5f); slow = .55f; sound.Play(sound.jump, .7f); break;
                case Ev.Land: Crown(p, n, size); sound.Play(sound.carve, .7f); break;
                case Ev.LipLand: Crown(p, n, size); wet = Mathf.Max(wet, .7f); shake = Mathf.Max(shake, .45f); sound.Play(sound.splash, .7f); break;
                case Ev.Breach: Crown(p, n, size); Burst(p, 26, n, 11f, .6f); sound.Play(sound.splash, 1f); break;
                case Ev.MegBreach: Crown(p, n, size); Burst(p, 90, n, 20f, 1.5f); shake = 1.2f; wet = 1f; sound.Play(sound.splash, 1f); sound.Play(sound.meg, 1f); break;
                case Ev.MegWarn: sound.Play(sound.meg, 1f); break;
                case Ev.Stomp: Crown(p, n, size); Burst(p, 40, n, 9f, .5f); slow = .5f; wet = Mathf.Max(wet, .6f); sound.Play(sound.splash, .9f); break;
                case Ev.NearMiss: wet = Mathf.Max(wet, .5f); flash = .5f; sound.Play(sound.whoosh, .7f); break;
                case Ev.Lunge: sound.Play(sound.whoosh, .6f); break;
                case Ev.Award: sound.Play(sound.score, .5f); break;
                case Ev.Hurt: Crown(surfer, Vector3.up, size); Burst(surfer, 45, Vector3.up, 7f, .45f, true); Burst(surfer, 30, Vector3.up, 9f, .5f); wet = 1f; shake = 1f; hurt = 1f; sound.Play(sound.bite, 1f); break;
            }
        }

        public void Reset() { wet = .4f; slow = rush = tube = flash = shake = hurt = 0f; }

        static int Count(float perSecond, float dt) { float n = perSecond * dt; return (int)n + (Random.value < n - (int)n ? 1 : 0); }

        public void Tick(Sim s, float dt, Vector3 surfer)
        {
            speed = s.speed; bool play = s.mode == Mode.Play, alive = s.mode != Mode.Dead; Vector3 p, n, t; s.Surf(0f, s.u, out p, out n, out t);
            float curl = s.CurlAt(0f), k = Mathf.Abs(s.lean), side = s.lean < 0f ? -1f : 1f; Vector3 fwd = Vector3.forward;
            wet = Mathf.Max(0f, wet - dt * .32f); flash = Mathf.Max(0f, flash - dt * 2.2f); shake = Mathf.Max(0f, shake - dt * 1.6f); hurt = Mathf.Max(0f, hurt - dt * 1.4f);
            rush += ((play && s.pump > 0f ? .8f : 0f) + Smooth(.3f, .8f, -s.vu) * .6f - rush) * Mathf.Min(1f, dt * 3.5f);
            if (play && s.lead < 16f) { tube += dt; wet = Mathf.Max(wet, Smooth(13f, 6f, s.lead) * .6f); }
            else if (play && s.lead > 19f)
            {
                if (tube > 1.6f) // the barrel spits you out in a blast of mist
                {
                    wet = flash = 1f; shake = Mathf.Max(shake, .5f); sound.Play(sound.spit, 1f);
                    for (int i = 0; i < 190; i++)
                    {
                        float a = Rand(0f, Tau), r = Rand(1f, 6f); Vector3 at = V(Rand(-16f, -7f), 4.5f + Mathf.Sin(a) * r * .7f, p.x + 2f + Mathf.Cos(a) * r), v = V(s.speed + Rand(14f, 34f), Rand(-1f, 3f), Rand(-3f, 3f));
                        if (i % 4 == 0) Drop(at, v, Rand(.6f, 1.3f)); else Mist(at, v, Rand(.6f, 2f), Rand(.6f, 1.3f));
                    }
                }
                tube = 0f;
            }
            if (alive && !s.air)
            {
                for (int i = Count(240f, dt); i > 0; i--) { float w = .6f + k * 2.2f; Mist(p + V(-1.1f + Rand(-.5f, .3f), .1f, 0f), fwd * s.speed * Rand(.45f, .8f) + n * w * 2.2f + t * side * w * 1.8f + new Vector3(Rand(-.6f, .6f), Rand(0f, 1.5f), 0f), Rand(.08f, .32f) * (1f + k), Rand(.3f, .65f)); }
                for (int i = Count(120f + k * 320f, dt); i > 0; i--) { float w = Rand(2f, 5f + k * 8f); Drop(p + V(-1f + Rand(-.4f, .3f), .15f, 0f), fwd * s.speed * Rand(.3f, .7f) + n * w + t * side * w * .6f + new Vector3(Rand(-1f, 1f), Rand(0f, 2f), 0f), Rand(.3f, .8f)); }
                if (curl > .62f && s.u > .2f && s.u < .8f) // trailing hand cuts a line in the wall
                {
                    Vector3 hp, hn, ht; s.Surf(-.35f, s.u + 1.45f / s.L, out hp, out hn, out ht);
                    for (int i = Count(150f, dt); i > 0; i--) { Vector3 v = fwd * s.speed * Rand(.4f, .7f) + hn * Rand(1f, 4f) + Vector3.up * Rand(0f, 2f); if (i % 2 == 0) Drop(hp + hn * .2f, v, Rand(.25f, .6f)); else Mist(hp + hn * .2f, v, Rand(.06f, .28f), Rand(.25f, .6f)); }
                }
                carved -= dt; if (k > .75f && carved <= 0f && play) { carved = .7f; sound.Play(sound.carve, .5f); }
            }
            if (alive && s.air) for (int i = Count(60f, dt); i > 0; i--) Drop(surfer + V(-Rand(.2f, 1.4f), 0f, Rand(-.3f, .3f)), V(s.speed * .5f, Rand(-1f, 1f), Rand(-1f, 1f)), Rand(.3f, .7f));
            for (int i = Count(480f, dt); i > 0; i--) // mist torn from the lip, whitewater where it lands
            {
                Water.Tip q = water.tips[Random.Range(0, water.tips.Length)]; if (q.p.z > 70f) continue;
                if (q.land > .4f && Random.value < .5f) Mist(new Vector3(q.p.x + Rand(-1f, 3f), Rand(0f, 1.5f), q.p.z), V(s.speed * .8f, Rand(3f, 9f), Rand(-2f, 5f)), Rand(.8f, 2.4f), Rand(.5f, 1.1f));
                else if (q.curl > .1f && q.curl < .95f) Mist(q.p + fwd * Rand(-1f, 1f), V(s.speed * .7f + Rand(-3f, 2f), Rand(-1f, 3f), Rand(-7f, 1f)), Rand(.3f, 1.3f), Rand(.5f, 1.3f));
            }
            foreach (Shark q in s.sharks) if (q.h > -1f)
            {
                Vector3 at = q.p + q.n * (q.h * (q.kind == Kind.Meg ? 1f : q.size)); // water pouring off the body
                for (int i = Count(q.h > .2f ? (q.kind == Kind.Meg ? 420f : 180f) : 40f, dt); i > 0; i--)
                    Drop(at + new Vector3(Rand(-.8f, .8f), Rand(-.6f, .5f), Rand(-1.6f, 1.6f)) * q.size, V(s.speed * .5f, Rand(-3f, 1f), Rand(-1f, 1f)), Rand(.4f, .9f));
            }
            Sheet(s, dt, p, n, t, side, k);
        }

        void Sheet(Sim s, float dt, Vector3 p, Vector3 n, Vector3 t, float side, float k)
        {
            float hard = s.air || s.mode == Mode.Dead ? 0f : Smooth(.12f, .85f, k) + rush * .25f, w = 4f + hard * 9.5f;
            for (int i = 0; i < SN; i++) { nodes[i].t += dt; nodes[i].p.z -= s.speed * .42f * dt; }
            var fresh = new Node { p = p + t * side * .25f - Vector3.forward, v = (n + t * side * 1.05f) * w + Vector3.up * 1.5f * hard, k = Mathf.Min(1f, hard), t = 0f };
            nodeTime += dt; int guard = 0;
            while (nodeTime > .02f && guard++ < SN) { nodeTime -= .02f; first = (first + SN - 1) % SN; nodes[first] = fresh; nodeId++; }
            nodes[first] = fresh;
            for (int i = 0; i < SN; i++)
            {
                Node q = nodes[(first + i) % SN];
                for (int j = 0; j < SR; j++)
                {
                    float f = j / (SR - 1f); int o = i * SR + j;
                    sheetPos[o] = q.p + new Vector3(q.v.x * f * q.t, q.v.y * f * q.t - 8f * f * q.t * q.t, -f * q.t * 2f);
                    sheetDat[o] = new Vector4((nodeId - i) % 4000 * .55f, f, Clamp(q.t / .75f, 0f, 1f), q.k * Smooth(0f, .05f, q.t) * Smooth(.75f, .45f, q.t));
                }
            }
            sheet.vertices = sheetPos; sheet.SetUVs(0, sheetDat); sheet.bounds = new Bounds(Vector3.zero, Vector3.one * 5000f);
        }
    }
}
