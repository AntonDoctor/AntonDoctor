using System;
using System.Collections.Generic;
using UnityEngine;
using static Jawbreak.K;

namespace Jawbreak
{
    /// <summary>Tileable gradient noise shared by textures and models.</summary>
    public static class Noise
    {
        static readonly float[] G = Fill();
        static float[] Fill()
        {
            var r = new System.Random(7); var g = new float[64 * 64 * 2];
            for (int i = 0; i < 64 * 64; i++) { float a = (float)r.NextDouble() * Tau; g[i * 2] = Mathf.Cos(a); g[i * 2 + 1] = Mathf.Sin(a); }
            return g;
        }
        static float Corner(int xi, int yi, float fx, float fy, int n)
        {
            int k = (((yi % n) + n) % n * 64 + ((xi % n) + n) % n) * 2;
            return G[k] * fx + G[k + 1] * fy;
        }
        /// <summary>Repeats every n cells. n must be 64 or less.</summary>
        public static float At(float x, float y, int n)
        {
            int xi = Mathf.FloorToInt(x), yi = Mathf.FloorToInt(y); float fx = x - xi, fy = y - yi;
            float u = fx * fx * fx * (fx * (fx * 6f - 15f) + 10f), v = fy * fy * fy * (fy * (fy * 6f - 15f) + 10f);
            float a = Mix(Corner(xi, yi, fx, fy, n), Corner(xi + 1, yi, fx - 1f, fy, n), u);
            float b = Mix(Corner(xi, yi + 1, fx, fy - 1f, n), Corner(xi + 1, yi + 1, fx - 1f, fy - 1f, n), u);
            return Mix(a, b, v);
        }
        public static float On(Vector3 p, float f) { return At(p.x * f + 20f, (p.y + Mathf.Abs(p.z) * .7f) * f + 20f, 64); }
    }

    /// <summary>Mesh under construction. Points are (forward, up, side) and right handed; ToMesh converts to Unity axes.</summary>
    public class Shape
    {
        public readonly List<Vector3> P = new List<Vector3>(), N = new List<Vector3>(), C = new List<Vector3>();
        public readonly List<Vector2> T = new List<Vector2>();
        public readonly List<int> I = new List<int>();

        /// <summary>Surface swept from at(u, v); v runs round the ring. Closed rings are welded so shading has no seam.</summary>
        public static Shape Loft(int nu, int nv, bool closed, Func<float, float, Vector3> at, Func<Vector3, float, Vector3> paint = null)
        {
            var s = new Shape(); int m = closed ? nv : nv + 1;
            for (int i = 0; i <= nu; i++) for (int j = 0; j < m; j++)
            {
                float u = (float)i / nu; Vector3 p = at(u, (float)j / nv);
                s.P.Add(p); s.T.Add(new Vector2(p.x * .33f + .5f, Mathf.Abs(p.z) * .3f + p.y * .3f)); s.C.Add(paint == null ? Vector3.one : paint(p, u));
            }
            for (int i = 0; i < nu; i++) for (int j = 0; j < nv; j++)
            {
                int a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m;
                s.I.Add(a); s.I.Add(c); s.I.Add(b); s.I.Add(b); s.I.Add(c); s.I.Add(d);
            }
            if (closed && s.Volume() < 0f) s.Flip();
            return s.Smooth();
        }

        float Volume() { float v = 0f; for (int i = 0; i < I.Count; i += 3) v += Vector3.Dot(P[I[i]], Vector3.Cross(P[I[i + 1]], P[I[i + 2]])); return v; }
        void Flip() { for (int i = 0; i < I.Count; i += 3) { int k = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = k; } }

        public Shape Smooth()
        {
            var n = new Vector3[P.Count];
            for (int i = 0; i < I.Count; i += 3)
            {
                Vector3 f = Vector3.Cross(P[I[i + 1]] - P[I[i]], P[I[i + 2]] - P[I[i]]);
                n[I[i]] += f; n[I[i + 1]] += f; n[I[i + 2]] += f;
            }
            N.Clear(); foreach (Vector3 v in n) { float l = v.magnitude; N.Add(l > 1e-12f ? v / l : Vector3.up); }
            return this;
        }

        /// <summary>Scale, roll about the side axis, roll about the forward axis, then move.</summary>
        public Shape Place(float x, float y, float z, float rx = 0f, float rz = 0f, float k = 1f)
        {
            float cz = Mathf.Cos(rz), sz = Mathf.Sin(rz), cx = Mathf.Cos(rx), sx = Mathf.Sin(rx);
            Func<Vector3, Vector3> turn = p => { float a = p.x * cz - p.y * sz, b = p.x * sz + p.y * cz; return new Vector3(a, b * cx - p.z * sx, b * sx + p.z * cx); };
            for (int i = 0; i < P.Count; i++) { P[i] = turn(P[i] * k) + new Vector3(x, y, z); N[i] = turn(N[i]); }
            return this;
        }

        public Shape Yaw(float a)
        {
            float c = Mathf.Cos(a), s = Mathf.Sin(a);
            for (int i = 0; i < P.Count; i++) { Vector3 p = P[i], n = N[i]; P[i] = new Vector3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); N[i] = new Vector3(n.x * c + n.z * s, n.y, n.z * c - n.x * s); }
            return this;
        }

        public Shape Add(Shape o)
        {
            int k = P.Count; P.AddRange(o.P); N.AddRange(o.N); C.AddRange(o.C); T.AddRange(o.T); foreach (int i in o.I) I.Add(i + k);
            return this;
        }

        public Mesh ToMesh(string name)
        {
            int n = P.Count; var p = new Vector3[n]; var q = new Vector3[n]; var c = new Color[n];
            for (int i = 0; i < n; i++) { p[i] = V(P[i].x, P[i].y, P[i].z); q[i] = V(N[i].x, N[i].y, N[i].z); c[i] = new Color(C[i].x, C[i].y, C[i].z, 1f); }
            var tri = new int[I.Count]; for (int i = 0; i < tri.Length; i += 3) { tri[i] = I[i]; tri[i + 1] = I[i + 2]; tri[i + 2] = I[i + 1]; }
            var m = new Mesh { name = name };
            if (n > 65000) m.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
            m.vertices = p; m.normals = q; m.colors = c; m.uv = T.ToArray(); m.triangles = tri; m.RecalculateBounds();
            return m;
        }

        /// <summary>Smooth curve through x, value pairs.</summary>
        public static float Curve(float[] k, float x)
        {
            int n = k.Length / 2, i = 1; while (i < n - 1 && x > k[i * 2]) i++;
            int o = Mathf.Max(i - 2, 0), e = Mathf.Min(i + 1, n - 1), a = i - 1;
            float ax = k[a * 2], ay = k[a * 2 + 1], bx = k[i * 2], by = k[i * 2 + 1], w = bx - ax, t = Clamp((x - ax) / w, 0f, 1f);
            float ta = (by - k[o * 2 + 1]) / Mathf.Max(.001f, bx - k[o * 2]) * w, tb = (k[e * 2 + 1] - ay) / Mathf.Max(.001f, k[e * 2] - ax) * w, t2 = t * t, t3 = t2 * t;
            return (2f * t3 - 3f * t2 + 1f) * ay + (t3 - 2f * t2 + t) * ta + (3f * t2 - 2f * t3) * by + (t3 - t2) * tb;
        }

        /// <summary>A fin with a real foil section, growing along up.</summary>
        public static Shape Wing(float span, Func<float, float> chord, Func<float, float> sweep, float thick, Func<Vector3, float, Vector3> paint)
        {
            return Loft(16, 16, true, (u, v) =>
            {
                float c = chord(u), a = v * Tau, x = Mathf.Cos(a), t = thick * c * (1f - u * .5f);
                return new Vector3(sweep(u) + x * c * .5f, span * u, Mathf.Sin(a) * t * (.35f + .65f * Mathf.Sqrt(Mathf.Max(0f, (x + 1f) / 2f))));
            }, paint);
        }

        public static Shape Ball(float x, float y, float z, Vector3 color)
        {
            return Loft(14, 18, true, (u, v) => { float a = u * Mathf.PI, r = Mathf.Sin(a); return new Vector3(Mathf.Cos(v * Tau) * r * x, Mathf.Cos(a) * y, Mathf.Sin(v * Tau) * r * z); }, (p, u) => color);
        }
    }

    /// <summary>Textures baked once at start.</summary>
    public static class Bake
    {
        const int S = 512;
        static byte B(float v) { return (byte)Clamp(v, 0f, 255f); }

        static Texture2D Make(Color32[] d, string name)
        {
            var t = new Texture2D(S, S, TextureFormat.RGBA32, true, true) { name = name, wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Trilinear, anisoLevel = 8 };
            t.SetPixels32(d); t.Apply(true, true); return t;
        }

        /// <summary>Ripples: slopes in red and green, height in blue.</summary>
        public static Texture2D Ripple()
        {
            var h = new float[S * S]; var d = new Color32[S * S];
            for (int y = 0; y < S; y++) for (int x = 0; x < S; x++)
            {
                float u = (float)x / S, v = (float)y / S, wx = Noise.At(u * 4f, v * 4f, 4) * .12f, wy = Noise.At(u * 4f + 9f, v * 4f + 5f, 4) * .12f, s = 0f, a = .5f; int n = 4;
                for (int o = 0; o < 5; o++) { s += (1f - Mathf.Abs(Noise.At((u + wx) * n + o, (v + wy) * n + o * 3, n)) * 2f) * a; a *= .46f; n *= 2; }
                h[y * S + x] = s;
            }
            for (int y = 0; y < S; y++) for (int x = 0; x < S; x++)
            {
                float dx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S], dy = h[(y + 1) % S * S + x] - h[(y + S - 1) % S * S + x];
                d[y * S + x] = new Color32(B(128f + dx * 1500f), B(128f + dy * 1500f), B(h[y * S + x] * 200f), 255);
            }
            return Make(d, "Ripple");
        }

        static float Wall(float[] c, int n, float u, float v) // distance to the nearest bubble wall
        {
            float x = u * n, y = v * n, a = 9f, b = 9f; int xi = Mathf.FloorToInt(x), yi = Mathf.FloorToInt(y);
            for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++)
            {
                int k = (((yi + j) % n + n) % n * n + ((xi + i) % n + n) % n) * 2; float dx = xi + i + c[k] - x, dy = yi + j + c[k + 1] - y, e = Mathf.Sqrt(dx * dx + dy * dy);
                if (e < a) { b = a; a = e; } else if (e < b) b = e;
            }
            return b - a;
        }

        /// <summary>Foam: lace in red, soft clouds in green, fine bubbles in blue.</summary>
        public static Texture2D Foam()
        {
            var r = new System.Random(3); Func<int, float[]> cells = n => { var c = new float[n * n * 2]; for (int i = 0; i < c.Length; i++) c[i] = (float)r.NextDouble(); return c; };
            float[] c1 = cells(7), c2 = cells(17), c3 = cells(43); var d = new Color32[S * S];
            for (int y = 0; y < S; y++) for (int x = 0; x < S; x++)
            {
                float u = (float)x / S, v = (float)y / S;
                float wx = Noise.At(u * 6f, v * 6f, 6) * .09f + Noise.At(u * 20f, v * 20f, 20) * .02f, wy = Noise.At(u * 6f + 3f, v * 6f + 8f, 6) * .09f + Noise.At(u * 20f + 7f, v * 20f, 20) * .02f;
                float s = 0f, a = .5f; int n = 5; for (int o = 0; o < 5; o++) { s += Noise.At(u * n + o, v * n, n) * a; a *= .55f; n = Mathf.Min(60, n * 2); }
                float lace = Mathf.Max(1f - Wall(c1, 7, u + wx, v + wy) * 2.6f, Mathf.Max((1f - Wall(c2, 17, u + wx, v + wy) * 2.2f) * .8f, (1f - Wall(c3, 43, u + wx * .5f, v + wy * .5f) * 1.7f) * .6f));
                d[y * S + x] = new Color32(B(lace * 200f + s * 130f + 20f), B(128f + s * 260f), B(128f + Noise.At(u * 60f, v * 60f, 60) * 190f + Noise.At(u * 30f, v * 30f, 30) * 90f), 255);
            }
            return Make(d, "Foam");
        }

        /// <summary>Skin: pores, blotches and old scars.</summary>
        public static Texture2D Skin()
        {
            var r = new System.Random(11); var d = new Color32[S * S];
            for (int y = 0; y < S; y++) for (int x = 0; x < S; x++) { float g = 225f + Noise.At(x * 60f / S, y * 60f / S, 60) * 60f + Noise.At(x * 12f / S, y * 12f / S, 12) * 45f; d[y * S + x] = new Color32(B(g), B(g), B(g), 255); }
            for (int i = 0; i < 26; i++)
            {
                float x = r.Next(S), y = r.Next(S), a = (float)r.NextDouble() * .8f - .4f, bend = (float)r.NextDouble() * .02f - .01f; int len = r.Next(20, 90);
                for (int k = 0; k < len; k++) { x += Mathf.Cos(a); y += Mathf.Sin(a); a += bend; d[(((int)y % S + S) % S) * S + ((int)x % S + S) % S] = new Color32(255, 255, 255, 255); }
            }
            return Make(d, "Skin");
        }
    }
}
