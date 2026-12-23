using UnityEngine;
using static Jawbreak.K;

namespace Jawbreak
{
    /// <summary>The breaking wave: a grid that is reshaped every frame, plus the numbers its shader needs.</summary>
    public class Water
    {
        public struct Tip { public Vector3 p; public float curl, land; }

        public const float Wrap = 210f;  // every texture tile size divides this, so scrolling never jumps
        const int NX = 120, Flat = 20, Face = 24, LipN = 24, Fall = 7, NU = Flat + Face + LipN + Fall;
        const float TrackStep = .35f;

        public readonly Tip[] tips = new Tip[NX];
        public readonly Material material;
        readonly float[] xs = new float[NX], track = new float[64];
        readonly Vector3[] pos = new Vector3[NX * NU], nor = new Vector3[NX * NU];
        readonly Vector4[] dat = new Vector4[NX * NU];
        readonly Vector4[] rings = new Vector4[6], shadows = new Vector4[Sim.MaxSharks];
        readonly float[] ringSize = new float[6], shadowDir = new float[Sim.MaxSharks];
        readonly Mesh mesh = new Mesh { name = "Wave" };
        float trackDist; int ringNext;

        public Water(Transform parent, Material mat)
        {
            material = mat;
            for (int i = 0; i < NX; i++) xs[i] = -18f + 300f * Mathf.Pow(i / (NX - 1f), 1.9f);
            for (int i = 0; i < track.Length; i++) track[i] = .45f;
            var tri = new int[(NX - 1) * (NU - 1) * 6]; int k = 0;
            for (int i = 0; i < NX - 1; i++) for (int j = 0; j < NU - 1; j++)
            {
                int a = i * NU + j, b = a + NU;
                tri[k++] = a; tri[k++] = a + 1; tri[k++] = b; tri[k++] = b; tri[k++] = a + 1; tri[k++] = b + 1;
            }
            mesh.MarkDynamic(); mesh.vertices = pos; mesh.normals = nor; mesh.SetUVs(0, dat); mesh.triangles = tri;
            Game.Piece("Wave", parent, mesh, mat, false);

            const float r = 2600f; // open ocean out to the horizon
            var sea = new Mesh { name = "Ocean" };
            sea.vertices = new[] { V(-r, -1.5f, r), V(r, -1.5f, r), V(r, -1.5f, -r), V(-r, -1.5f, -r) };
            sea.normals = new[] { Vector3.up, Vector3.up, Vector3.up, Vector3.up };
            var far = new Vector4(-9f, 0f, 0f, -9f); sea.SetUVs(0, new[] { far, far, far, far });
            sea.triangles = new[] { 0, 2, 1, 0, 3, 2 }; sea.RecalculateBounds();
            Game.Piece("Ocean", parent, sea, mat, false);
        }

        public void Ring(Vector3 p, float size) { ringNext = (ringNext + 1) % rings.Length; rings[ringNext] = new Vector4(p.z, p.y, p.x, .01f); ringSize[ringNext] = size; }

        public void Tick(Sim s, float dt, Vector3 board)
        {
            trackDist += s.speed * dt;
            int steps = Mathf.Min(63, Mathf.FloorToInt(trackDist / TrackStep)); trackDist -= steps * TrackStep;
            if (steps > 0) { for (int i = 63; i >= steps; i--) track[i] = track[i - steps]; for (int i = 0; i < steps; i++) track[i] = s.air ? -9f : s.u; }
            Build(s);

            for (int i = 0; i < rings.Length; i++) if (rings[i].w > 0f)
            {
                Vector4 r = rings[i]; r.w += dt; r.x -= s.speed * .8f * dt; if (r.w > 1.3f) r.w = 0f; rings[i] = r;
            }
            for (int i = 0; i < Sim.MaxSharks; i++)
            {
                if (i < s.sharks.Count && !s.sharks[i].stomped)
                {
                    Shark k = s.sharks[i]; bool lurk = k.kind == Kind.Leaper || k.kind == Kind.Meg; float size = k.kind == Kind.Meg ? 3.1f : 1.15f * k.size;
                    shadows[i] = new Vector4(k.p.z, k.p.y, k.p.x, lurk && k.warn ? -size : size); shadowDir[i] = k.Dir;
                }
                else shadows[i] = new Vector4(0f, -999f, 0f, 1f);
            }
            material.SetVectorArray("_Ring", rings); material.SetFloatArray("_RingSize", ringSize);
            material.SetVectorArray("_Shark", shadows); material.SetFloatArray("_SharkDir", shadowDir);
            material.SetFloat("_T", s.time); material.SetFloat("_Dist", s.dist % Wrap); material.SetFloat("_Flow", s.time * 5f % Wrap); material.SetFloat("_L", s.L);
            float touch = s.mode == Mode.Dead ? 0f : s.air ? Mathf.Max(0f, 1f - s.h * .5f) : 1f;
            material.SetVector("_Me", new Vector4(board.z - .35f, board.y, board.x, touch));
        }

        void Build(Sim s)
        {
            for (int i = 0; i < NX; i++)
            {
                float x = xs[i], c = s.CurlAt(x), L = s.L * Sim.SizeAt(x), A = Sim.AngleAt(c), z0 = Sim.BendAt(x), R = L / A, y = 0f, z = 0f;
                float tr = Clamp(-x / TrackStep, 0f, 62f); int ti = (int)tr; float wake = Mix(track[ti], track[ti + 1], tr - ti);
                int o = i * NU + Flat;
                for (int j = 0; j < Face; j++)
                {
                    float u = j / (Face - 1f), a = A * u; y = R * (1f - Mathf.Cos(a)); z = -R * Mathf.Sin(a);
                    pos[o] = V(x, y, z + z0); dat[o++] = new Vector4(u, 0f, c, wake);
                }
                float X = x + s.dist, lump = Mathf.Sin(X * .9f) * .5f + Mathf.Sin(X * 2.3f + 1f) * .3f + Mathf.Sin(X * .37f + 2f) * .6f;
                float len = L * Mix(.62f, 1.15f, c * c) / LipN, cs = Smooth(0f, 1f, c);
                for (int j = 1; j <= LipN; j++) // the lip: a rounded crest while open, a thrown sheet when it curls
                {
                    float w = j / (float)LipN, a = Mix(Mix(A, -.35f, Smooth(0f, .6f, w)), Mix(A, 4.45f, w), cs), b = w * w * c * lump;
                    y += Mathf.Sin(a) * len; z -= Mathf.Cos(a) * len;
                    pos[o] = V(x, y + b * .35f, z + b * .7f + z0); dat[o++] = new Vector4(1f + w * .7f, Smooth(.5f, 1f, w) * Smooth(.12f, .5f, c) * .72f, c, wake);
                }
                tips[i].p = V(x, y, z + z0); tips[i].curl = c;
                float drop = Mathf.Max(0f, y) * Smooth(.72f, .97f, c);
                for (int j = 1; j <= Fall; j++)
                {
                    float w = j / (float)Fall;
                    pos[o] = V(x, y - drop * w, z + w * w * 1.2f * c + c * lump * (.7f + .5f * Mathf.Sin(X * 1.3f + w * 3f)) + z0);
                    dat[o++] = new Vector4(1.7f + w * .3f, Smooth(.1f, .5f, c) * Mix(.72f, 1f, w), c, wake);
                }
                float land = tips[i].land = Smooth(.8f, .97f, c), zl = z + 1.2f; o = i * NU;
                for (int j = 0; j < Flat; j++) // flat water in front, with whitewater where the lip lands
                {
                    float f = 1f - j / (float)Flat, pz = 2.2f * s.L * f + 500f * Mathf.Pow(f, 5f), d = pz - zl, foam = land * Mathf.Exp(d > 0f ? -d * .05f : -d * d * .12f);
                    float py = Mathf.Sin(pz * .13f + X * .07f + s.time) * .25f * Smooth(8f, 30f, pz) + foam * (.9f + .55f * Mathf.Sin(X * 1.1f + pz * .9f) + .4f * Mathf.Sin(X * 2.1f - pz * 1.7f));
                    pos[o] = V(x, py, pz + z0); dat[o++] = new Vector4(-pz / s.L, foam, c, wake);
                }
            }
            for (int i = 0; i < NX; i++) for (int j = 0; j < NU; j++)
            {
                Vector3 a = pos[Mathf.Min(i + 1, NX - 1) * NU + j] - pos[Mathf.Max(i - 1, 0) * NU + j], b = pos[i * NU + Mathf.Min(j + 1, NU - 1)] - pos[i * NU + Mathf.Max(j - 1, 0)];
                nor[i * NU + j] = Vector3.Cross(b, a).normalized;
            }
            mesh.vertices = pos; mesh.normals = nor; mesh.SetUVs(0, dat);
            mesh.bounds = new Bounds(Vector3.zero, Vector3.one * 5000f);
        }
    }
}
