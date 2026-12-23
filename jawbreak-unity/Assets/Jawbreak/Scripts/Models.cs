using System;
using UnityEngine;
using static Jawbreak.K;

namespace Jawbreak
{
    /// <summary>Every model in the game, grown from curves.</summary>
    public static class Models
    {
        // great white silhouette: x along the body, then height or half width
        static readonly float[] Top = { -2.75f, .12f, -2.4f, .14f, -1.8f, .27f, -1f, .57f, -.2f, .84f, .6f, .93f, 1.4f, .82f, 1.9f, .69f, 2.4f, .50f, 2.8f, .29f, 3f, .13f, 3.08f, 0f };
        static readonly float[] Bottom = { -2.75f, .11f, -2.4f, .13f, -1.8f, .25f, -1f, .53f, -.2f, .82f, .6f, .90f, 1.4f, .76f, 3f, .5f };
        static readonly float[] Wide = { -2.75f, .13f, -2.4f, .19f, -1.8f, .24f, -1f, .48f, -.2f, .73f, .6f, .83f, 1.4f, .77f, 1.9f, .67f, 2.4f, .50f, 2.8f, .30f, 3f, .15f, 3.08f, .01f };
        static readonly Vector3 Slate = new Vector3(.052f, .068f, .078f), Belly = new Vector3(.47f, .49f, .47f);
        public const float Hinge = 1.38f;

        static float Lip(float x) { return Mix(-.32f, -.10f, Clamp((x - 1.3f) / 1.75f, 0f, 1f)); }
        static float Pow(float a, float b) { return Mathf.Pow(Mathf.Max(0f, a), b); }

        static Vector3 Hide(Vector3 p, float u)
        {
            float n = Noise.On(p, 2.2f), k = Smooth(-.05f, .06f, p.y + .20f + n * .30f), m = 1f + n * .55f + Noise.On(p, 9f) * .35f;
            return Vector3.Lerp(Belly * (1f + n * .15f), Slate * m, k);
        }
        static Vector3 FinSkin(Vector3 p, float u) { return Slate * (1f + Noise.On(p, 5f) * .5f - u * .3f); }

        public static Mesh SharkBody()
        {
            Shape b = Shape.Loft(64, 44, true, (u, v) =>
            {
                float x = Mix(-2.75f, 1.42f, u), a = v * Tau, s = Mathf.Sin(a);
                return new Vector3(x, s > 0f ? Shape.Curve(Top, x) * Pow(s, .94f) : -Shape.Curve(Bottom, x) * Pow(-s, .88f), Shape.Curve(Wide, x) * Mathf.Cos(a));
            }, Hide);
            b.Add(Shape.Wing(1.12f, u => (1.15f * Pow(1f - u, .72f) + .05f) * .95f, u => -.62f * u - .25f * u * u, .11f, FinSkin).Place(.1f, .82f, 0f));
            b.Add(Shape.Wing(.22f, u => .26f * (1f - u) + .04f, u => -.2f * u, .12f, FinSkin).Place(-1.75f, .24f, 0f));
            for (int q = -1; q <= 1; q += 2)
            {
                float s = q;
                b.Add(Shape.Wing(1.75f, u => .78f * Pow(1f - u, .6f) + .04f, u => -.55f * u - .55f * u * u, .11f, (p, u) => p.z * s < 0f && p.y < 1.35f ? Belly * .85f : Slate * .95f).Place(.62f, -.42f, s * .62f, s * 1.98f));
                b.Add(Shape.Wing(.42f, u => .4f * (1f - u) + .04f, u => -.3f * u, .11f, FinSkin).Place(-1.35f, -.33f, s * .26f, s * 2.4f));
                for (int i = 0; i < 5; i++) // gill slits
                {
                    float x0 = 1.27f - i * .135f;
                    b.Add(Shape.Loft(12, 6, true, (u, v) =>
                    {
                        float t = Mix(-.52f, .52f, u), a = v * Tau, w = .022f * Mathf.Sin(Mathf.PI * Clamp(u, .03f, .97f)), x = x0 - .09f * (1f - t * t * 3f) + Mathf.Cos(a) * w, h = Shape.Curve(Top, x), y = t * h;
                        return new Vector3(x, y, s * (Shape.Curve(Wide, x) * Mathf.Sqrt(Mathf.Max(0f, 1f - y / h * (y / h))) + .004f + Mathf.Sin(a) * .012f));
                    }, (p, u) => new Vector3(.008f, .010f, .012f)));
                }
                b.Add(Shape.Loft(14, 8, true, (u, v) => { float a = v * Tau; return new Vector3(Mix(-2.7f, -1.9f, u), Mathf.Sin(a) * .03f, s * (.13f + .10f * Mathf.Sin(Mathf.PI * u) + Mathf.Cos(a) * .05f)); }, FinSkin));
            }
            b.Add(Shape.Wing(1.38f, u => .62f * Pow(1f - u, .7f) + .05f, u => -.62f * u - .3f * u * u, .09f, FinSkin).Place(-2.7f, .02f, 0f));
            b.Add(Shape.Wing(1.12f, u => .58f * Pow(1f - u, .7f) + .05f, u => -.45f * u - .25f * u * u, .09f, FinSkin).Place(-2.7f, -.02f, 0f, Mathf.PI));
            return b.ToMesh("Shark body");
        }

        /// <summary>One jaw with its gums, two rows of teeth and the inside of the mouth. Origin is the hinge.</summary>
        public static Mesh SharkJaw(bool upper)
        {
            float len = upper ? 1.70f : 1.30f, rx = upper ? 1.14f : 1.06f, rz = upper ? .62f : .57f, sg = upper ? -1f : 1f;
            Vector3 gum = new Vector3(.42f, .10f, .10f), raw = new Vector3(.20f, .018f, .020f), dark = new Vector3(.012f, .002f, .003f);
            Func<float, float> half = x => upper ? Shape.Curve(Wide, x) * .985f : .635f * Pow(1f - Pow((x - 1.3f) / 1.38f, 2.4f), .5f);
            Shape j = Shape.Loft(34, 30, false, (u, v) =>
            {
                float x = Mix(1.26f, Hinge + len - .02f, Pow(u, .8f)), a = v * Mathf.PI, s = Mathf.Sin(a), w = half(x), m = Lip(x);
                return new Vector3(x, upper ? m + (Shape.Curve(Top, x) - m) * Pow(s, .85f) : m - .03f - Mix(.47f, .10f, Pow(u, 1.6f)) * Pow(s, .7f), w * Mathf.Cos(a));
            }, Hide);
            j.Add(Shape.Loft(18, 20, false, (u, v) =>
            {
                float x = Mix(1.27f, Hinge + len - .03f, u), k = v * 2f - 1f;
                return new Vector3(x, Lip(x) + (upper ? 1f : -.7f) * .26f * (1f - k * k) * (1f - u * u) - (upper ? 0f : .03f), k * half(x) * .985f);
            }, (p, u) => Vector3.Lerp(dark, raw, Smooth(.05f, .8f, u))));
            Func<float, float, Vector3> arc = (b, k) => { float x = 1.47f + rx * k * Mathf.Cos(b); return new Vector3(x, Lip(x), rz * k * Mathf.Sin(b)); };
            j.Add(Shape.Loft(40, 10, true, (u, v) =>
            {
                float b = Mix(-1.5f, 1.5f, u), a = v * Tau, r = .062f; Vector3 c = arc(b, 1f);
                return new Vector3(c.x + Mathf.Cos(b) * Mathf.Cos(a) * r, c.y + sg * .015f + Mathf.Sin(a) * r * 1.15f, c.z + Mathf.Sin(b) * Mathf.Cos(a) * r);
            }, (p, u) => gum * (1f + Noise.On(p, 12f) * .6f)));
            var rng = new System.Random(5); Func<float, float, float> R = (a, b) => a + (float)rng.NextDouble() * (b - a);
            for (int row = 0; row < 2; row++)
            {
                int n = row == 0 ? (upper ? 22 : 24) : 19; float back = row == 0 ? 1f : .87f, size = row == 0 ? (upper ? .235f : .19f) : .13f;
                for (int i = 0; i < n; i++)
                {
                    float b = Mix(-1.42f, 1.42f, (i + .5f) / n), h = size * (.62f + .5f * Mathf.Cos(b)) * R(.88f, 1.1f), w = (upper ? .062f : .042f) * (row == 0 ? 1f : .8f), lean = R(-.12f, .12f), cb = Mathf.Cos(b), sb = Mathf.Sin(b); Vector3 c = arc(b, back);
                    j.Add(Shape.Loft(5, 8, true, (u, v) =>
                    {
                        float a = v * Tau, e = (1f - Pow(u, 1.25f)) * w, al = Mathf.Cos(a) * e + lean * u * h * .4f, ou = Mathf.Sin(a) * e * .36f - u * u * h * .16f;
                        return new Vector3(c.x - sb * al + cb * ou, c.y + sg * (.03f + u * h), c.z + cb * al + sb * ou);
                    }, (p, u) => new Vector3(.92f, .78f + .1f * u, .56f + .22f * u)));
                }
            }
            if (upper) for (int s = -1; s <= 1; s += 2)
            {
                j.Add(Shape.Ball(.05f, .017f, .028f, new Vector3(.01f, .01f, .01f)).Place(2.72f, .015f, s * Shape.Curve(Wide, 2.72f) * .97f));
                j.Add(Shape.Ball(.082f, .082f, .082f, new Vector3(.002f, .002f, .002f)).Place(2.02f, .17f, s * (Shape.Curve(Wide, 2.02f) * .945f - .015f)));
            }
            return j.Place(-Hinge, 0f, 0f).ToMesh(upper ? "Upper jaw" : "Lower jaw");
        }

        public static Mesh SharkThroat()
        {
            return Shape.Loft(2, 28, true, (u, v) => new Vector3(1.30f, Mathf.Sin(v * Tau) * .74f * u, Mathf.Cos(v * Tau) * .76f * u), (p, u) => new Vector3(.006f, .001f, .001f)).ToMesh("Throat");
        }

        // ---------- board ----------
        const int Cuts = 91;
        /// <summary>Half widths of the board at step i with the bites taken out: x = beach side, y = wave side (negative).</summary>
        public static Vector2 Rail(int i, int lives)
        {
            float t = i / (Cuts - 1f), w = .3f * Mathf.Pow(Mathf.Sin(Mathf.PI * Mathf.Pow(Mix(.05f, 1f, t), .85f)), .62f);
            if (float.IsNaN(w)) w = 0f;
            return new Vector2(w - (lives < 3 ? Bite(t, .2f, .12f, i) : 0f), -w + (lives < 2 ? Bite(t, .72f, .13f, i) : 0f));
        }
        static float Bite(float t, float c, float r, int i) { float d = (t - c) / r; return d * d < 1f ? .34f * Mathf.Sqrt(1f - d * d) + .02f * Mathf.Sin(i * 1.9f) : 0f; }

        public static Mesh Board(int lives)
        {
            Shape b = Shape.Loft(Cuts - 1, 28, true, (u, v) =>
            {
                int i = Mathf.RoundToInt(u * (Cuts - 1)); Vector2 r = Rail(i, lives); float x = u * 2.5f - 1.25f, a = v * Tau, s = Mathf.Sin(a);
                float th = .046f * Mathf.Min(1f, 6f * (1f - Mathf.Abs(x) / 1.27f) + .25f);
                float rock = (x > .3f ? (x - .3f) * (x - .3f) * .22f : 0f) + (x < -.8f ? (x + .8f) * (x + .8f) * .15f : 0f);
                return new Vector3(x, .04f + Mathf.Sign(s) * Pow(Mathf.Abs(s), .75f) * th + rock, -((r.x + r.y) / 2f + (r.x - r.y) / 2f * Mathf.Cos(a)));
            }, (p, u) =>
            {
                int i = Mathf.RoundToInt(u * (Cuts - 1)); Vector2 r = Rail(i, lives), full = Rail(i, 3); float z = -p.z, edge = z > 0f ? r.x : r.y;
                bool cut = z > 0f ? full.x - r.x > .02f : r.y - full.y > .02f;
                if (cut && Mathf.Abs(z - edge) < .07f) return new Vector3(.62f, .47f, .27f);      // torn foam core
                if (Mathf.Abs(z) < .009f) return new Vector3(.20f, .10f, .04f);                    // stringer
                if (Mathf.Abs(z) / Mathf.Max(.02f, full.x) > .80f) return new Vector3(.88f, .42f, .05f);
                if ((p.x > .45f && p.x < .62f) || (p.x > .66f && p.x < .72f)) return new Vector3(.62f, .035f, .025f);
                return new Vector3(.84f, .82f, .74f);
            });
            b.Add(Shape.Loft(10, 12, false, (u, v) => new Vector3(Mix(-1.08f, -.72f, u), .098f + .012f * Mathf.Sin(Mathf.PI * v) + (u < .12f ? .03f : 0f), (v - .5f) * .30f * (.7f + .3f * u) + (lives < 3 ? .05f : 0f)),
                (p, u) => Vector3.one * (Mathf.Sin(p.x * 110f) * Mathf.Sin(p.z * 110f) > 0f ? .035f : .018f)));
            float[] fins = { -1f, 0f, .9f, -.78f, .15f, 1f, -.78f, -.15f, 1f };
            for (int i = 0; i < 9; i += 3) b.Add(Shape.Wing(.2f, u => .15f * (1f - u * .8f), u => -.11f * u, .07f, (p, u) => Vector3.one * .03f).Place(fins[i], 0f, fins[i + 1], Mathf.PI, 0f, fins[i + 2]));
            return b.ToMesh("Board " + lives);
        }

        // ---------- surfer parts ----------
        public static readonly Vector3 Suit = new Vector3(.014f, .017f, .022f), Panel = new Vector3(.46f, .025f, .018f), Flesh = new Vector3(.485f, .191f, .078f), Hair = new Vector3(.195f, .084f, .021f);

        /// <summary>Muscle profile from the near joint (+side axis) to the far joint, one unit long.</summary>
        public static Mesh Muscle(Vector3 color, params float[] profile)
        {
            // built with length on the forward axis so that LookRotation can aim it
            return Shape.Loft(16, 16, true, (u, v) => { float r = Shape.Curve(profile, u), a = v * Tau; return new Vector3(.5f - u, Mathf.Sin(a) * r, Mathf.Cos(a) * r); }, (p, u) => color).ToMesh("Limb");
        }

        public static Mesh Ball(Vector3 color) { return Shape.Ball(1f, 1f, 1f, color).ToMesh("Joint"); }

        public static Mesh Torso()
        {
            float[] W = { 0f, .10f, .1f, .150f, .32f, .128f, .62f, .165f, .82f, .190f, .93f, .135f, 1f, .058f }, D = { 0f, .09f, .12f, .115f, .35f, .092f, .68f, .115f, .85f, .092f, 1f, .055f };
            Shape t = Shape.Loft(26, 26, true, (u, v) =>
            {
                float a = v * Tau, c = Mathf.Cos(a), s = Mathf.Sin(a), d = Shape.Curve(D, u);
                return new Vector3(s * d * (s < 0f ? 1f - .22f * Mathf.Exp(-c * c * 14f) * Smooth(.2f, .6f, u) : 1.05f), u * .60f - .06f, c * Shape.Curve(W, u));
            }, (p, u) => Suit);
            t.Add(Shape.Loft(12, 6, true, (u, v) => { float a = v * Tau; return new Vector3(-.082f - .012f * Mathf.Sin(u * 3.1f) + Mathf.Sin(a) * .006f, .12f + u * .30f, Mathf.Cos(a) * .008f); }, (p, u) => Panel));
            return t.ToMesh("Torso");
        }

        public static Mesh Head()
        {
            Shape h = Shape.Loft(22, 22, true, (u, v) =>
            {
                float a = v * Tau, y = Mathf.Cos(u * Mathf.PI), r = Mathf.Sin(u * Mathf.PI), low = Smooth(.1f, -1f, y), s = Mathf.Sin(a);
                return new Vector3(s * r * Mix(.098f, .076f, low) + low * .022f + (s > .8f ? .012f * Mathf.Exp(-(y + .12f) * (y + .12f) * 30f) : 0f), y * .128f, Mathf.Cos(a) * r * Mix(.080f, .054f, low));
            }, (p, u) => Flesh);
            h.Add(Shape.Loft(8, 14, true, (u, v) => { float r = Mix(.045f, .058f, u); return new Vector3(Mathf.Sin(v * Tau) * r - .018f, -.075f - u * .15f, Mathf.Cos(v * Tau) * r); }, (p, u) => Flesh));
            for (int s = -1; s <= 1; s += 2) h.Add(Shape.Ball(.018f, .030f, .011f, Flesh).Place(-.004f, -.012f, s * .079f));
            h.Add(Shape.Loft(14, 24, true, (u, v) => { float a = v * Tau, t = u * (Mathf.Sin(a) > .3f ? .36f : .58f) * Mathf.PI, r = Mathf.Sin(t); return new Vector3(Mathf.Sin(a) * r * .106f - .006f, Mathf.Cos(t) * .137f + .003f, Mathf.Cos(a) * r * .088f); }, (p, u) => Hair * .6f));
            var rng = new System.Random(9); Func<float, float, float> R = (a, b) => a + (float)rng.NextDouble() * (b - a);
            for (int i = 0; i < 92; i++) // wet locks from the crown down
            {
                float a = R(.15f, .85f) * Tau + Mathf.PI / 2f, side = Mathf.Sin(a), start = R(.02f, .30f), end = side > .1f ? R(.42f, .5f) : R(.60f, .80f), w = R(.009f, .020f), twist = R(-.35f, .35f), lift = R(0f, .05f), tone = R(.45f, 1.35f); int n = i;
                h.Add(Shape.Loft(9, 5, true, (u, v) =>
                {
                    float t = Mix(start, end, u) * Mathf.PI, b = a + twist * u, k = 1.02f + lift * u + .03f * Mathf.Sin(u * 9f + n), r = Mathf.Sin(t), q = v * Tau, wd = w * Pow(Mathf.Sin(Mathf.PI * Mix(.12f, .97f, u)), .6f), sb = Mathf.Sin(b), cb = Mathf.Cos(b), cq = Mathf.Cos(q), sq = Mathf.Sin(q);
                    float x = sb * r * .110f * k - .006f - (side < 0f ? u * u * .035f : 0f), y = Mathf.Cos(t) * .141f * k, z = cb * r * .091f * k;
                    return new Vector3(x + cb * cq * wd + sb * sq * wd * .45f, y + (1f - r) * sq * wd * .5f, z - sb * cq * wd + cb * sq * wd * .45f);
                }, (p, u) => Hair * tone));
            }
            return h.ToMesh("Head");
        }

        /// <summary>Fingers point along minus forward, matching the limbs.</summary>
        public static Mesh Hand()
        {
            Shape h = Shape.Ball(.048f, .015f, .032f, Flesh);
            for (int i = 0; i < 4; i++) h.Add(Shape.Ball(.036f, .0075f, .0075f, Flesh).Yaw((i - 1.5f) * .12f).Place(-.07f + Mathf.Abs(i - 1.5f) * .006f, 0f, (i - 1.5f) * .017f));
            h.Add(Shape.Ball(.03f, .009f, .009f, Flesh).Yaw(.7f).Place(-.018f, 0f, .036f));
            return h.ToMesh("Hand");
        }

        /// <summary>Toes point at the wave (minus side).</summary>
        public static Mesh Foot()
        {
            float[] W = { 0f, .012f, .12f, .034f, .5f, .034f, .8f, .046f, 1f, .016f }, H = { 0f, .02f, .15f, .05f, .4f, .042f, .8f, .018f, 1f, .008f };
            return Shape.Loft(12, 12, true, (u, v) => { float a = v * Tau, h = Shape.Curve(H, u); return new Vector3(Mathf.Cos(a) * Shape.Curve(W, u), Mathf.Max(0f, Mathf.Sin(a) * h + h * .7f), .07f - u * .23f); }, (p, u) => Flesh).ToMesh("Foot");
        }

        public static Mesh Ring(float radius, float tube, Vector3 color, bool upright)
        {
            return Shape.Loft(60, 8, true, (u, v) =>
            {
                float a = u * Tau, b = v * Tau, r = radius + Mathf.Cos(b) * tube, y = Mathf.Sin(b) * tube;
                return upright ? new Vector3(y, Mathf.Sin(a) * r, Mathf.Cos(a) * r) : new Vector3(Mathf.Cos(a) * r, y, Mathf.Sin(a) * r);
            }, (p, u) => color).ToMesh("Ring");
        }

        // ---------- scenery ----------
        public static Mesh GullWing(float s)
        {
            return Shape.Loft(8, 8, true, (u, v) => { float a = v * Tau, c = .30f * Pow(1f - u, .55f) + .015f; return new Vector3(Mathf.Cos(a) * c * .5f - u * u * .42f + Mathf.Sin(u * 3f) * .10f, Mathf.Sin(a) * .025f * (1f - u) + Mathf.Sin(u * 2.6f) * .14f, s * u * 1.15f); }, (p, u) => u > .82f ? Vector3.one * .03f : new Vector3(.55f, .56f, .58f)).ToMesh("Gull wing");
        }
        public static Mesh GullBody()
        {
            return Shape.Loft(12, 10, true, (u, v) => { float a = v * Tau, r = .115f * Pow(Mathf.Sin(Mathf.PI * Mix(.04f, .97f, u)), .8f); return new Vector3(Mix(-.5f, .45f, u), Mathf.Sin(a) * r, Mathf.Cos(a) * r); }, (p, u) => u > .97f ? new Vector3(.6f, .3f, .03f) : Vector3.one * .75f).ToMesh("Gull body");
        }

        /// <summary>Eroded volcanic island, already placed on the horizon and tinted by haze.</summary>
        public static Mesh Island()
        {
            Func<float, float, float, float, float, float, float> peak = (x, z, a, b, r, h) => h * Mathf.Exp(-Mathf.Sqrt((x - a) / r * ((x - a) / r) + (z - b) / (r * .7f) * ((z - b) / (r * .7f))) * 1.5f);
            Shape s = Shape.Loft(80, 190, false, (u, v) =>
            {
                float x = (v - .5f) * 1000f, z = (u - .5f) * 420f, rg = 0f, a = 1f, f = .011f;
                for (int o = 0; o < 5; o++) { rg += (1f - Mathf.Abs(Noise.At(x * f + 40f, z * f + 40f, 64)) * 2.6f) * a; a *= .5f; f *= 2.05f; }
                float y = (peak(x, z, -120f, 0f, 190f, 300f) + peak(x, z, 150f, 40f, 170f, 190f) + peak(x, z, 330f, 0f, 130f, 90f) + peak(x, z, -330f, 20f, 120f, 80f)) * (.52f + rg * .30f) - 16f;
                return new Vector3(x, y, z);
            });
            Vector3 sun = new Vector3(-.25f, .45f, .85f).normalized, haze = new Vector3(.80f, .50f, .34f);
            for (int i = 0; i < s.P.Count; i++)
            {
                Vector3 n = s.N[i]; if (n.y < 0f) n = -n; float l = Mathf.Max(0f, -n.x * sun.x + n.y * sun.y + n.z * sun.z);
                s.C[i] = Vector3.Lerp(new Vector3(.05f + l * .30f, .06f + l * .19f, .07f + l * .11f), haze, Clamp(.60f - s.P[i].y * .0011f, .3f, .8f));
            }
            return s.Yaw(-Mathf.PI / 2f + .18f).Place(1500f, 0f, 250f).ToMesh("Island");
        }
    }
}
