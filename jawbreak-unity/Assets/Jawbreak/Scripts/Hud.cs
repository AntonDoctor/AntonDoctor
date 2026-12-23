using System;
using UnityEngine;

namespace Jawbreak
{
    /// <summary>Score, warnings and menus.</summary>
    public class Hud
    {
        static readonly Color Ink = new Color(1f, .97f, .92f), Deep = new Color(.016f, .149f, .18f), Red = new Color(1f, .23f, .18f), Sun = new Color(1f, .82f, .4f);
        readonly Font title = Resources.Load<Font>("Jawbreak/Title"), text = Resources.Load<Font>("Jawbreak/Text");
        readonly Texture2D[] boards = new Texture2D[4];
        string toast = ""; bool toastBad; float toastTime = -9f;
        float scale = 1f, W, H;

        public Hud() { for (int i = 1; i < 4; i++) boards[i] = BoardIcon(i); boards[0] = boards[1]; }

        static Texture2D BoardIcon(int lives)
        {
            const int w = 264, h = 74; var t = new Texture2D(w, h, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp }; var d = new Color[w * h];
            for (int x = 0; x < w; x++)
            {
                Vector2 r = Models.Rail(Mathf.Clamp(Mathf.RoundToInt((x - 6f) / (w - 12f) * 90f), 0, 90), lives); bool on = x > 5 && x < w - 6;
                for (int y = 0; y < h; y++) { float z = (h * .5f - y) / 105f, m = Mathf.Min(r.x - z, z - r.y) * 105f; Color c = m > 3f ? Sun : Deep; c.a = on ? Mathf.Clamp01(m + 1f) : 0f; d[y * w + x] = c; }
            }
            t.SetPixels(d); t.Apply(); return t;
        }

        public void Toast(string s, bool bad) { toast = s; toastBad = bad; toastTime = Time.unscaledTime; }

        GUIStyle Style(int size, bool big, TextAnchor a) { return new GUIStyle { font = big ? title : text, fontSize = size, alignment = a, wordWrap = true, normal = { textColor = Color.white } }; }

        void Label(Rect r, string s, int size, Color c, bool big = false, TextAnchor a = TextAnchor.UpperLeft, int shadow = 2)
        {
            GUIStyle st = Style(size, big, a); Color old = GUI.color;
            GUI.color = new Color(Deep.r, Deep.g, Deep.b, c.a * .85f); GUI.Label(new Rect(r.x, r.y + shadow, r.width, r.height), s, st);
            GUI.color = c; GUI.Label(r, s, st); GUI.color = old;
        }

        static void Box(Rect r, Color c, float radius) { GUI.DrawTexture(r, Texture2D.whiteTexture, ScaleMode.StretchToFill, true, 0f, c, 0f, radius); }

        bool Button(Rect r, string s, int size, Color c)
        {
            bool over = r.Contains(Event.current.mousePosition); if (over) c = Color.Lerp(c, Color.white, .15f);
            Box(r, c, 8f); GUI.Label(r, s, Style(size, false, TextAnchor.MiddleCenter));
            return GUI.Button(r, GUIContent.none, GUIStyle.none);
        }

        public Rect JumpArea { get { return new Rect(Screen.width - 190f * scale, 20f * scale, 170f * scale, 170f * scale); } } // screen pixels, from the bottom

        public void Draw(Game g)
        {
            Sim s = g.sim; scale = Mathf.Max(.5f, Mathf.Min(Screen.height / 720f, Screen.width / 640f)); W = Screen.width / scale; H = Screen.height / scale;
            GUI.matrix = Matrix4x4.Scale(new Vector3(scale, scale, 1f));
            if (s.mode == Mode.Play || s.mode == Mode.Dead) Ride(g, s); else Menu(g, s);
            float t = Time.unscaledTime - toastTime;
            if (t < 1.5f)
            {
                float a = Mathf.Clamp01(t * 10f) * Mathf.Clamp01((1.5f - t) * 3f); Color c = toastBad ? new Color(1f, .5f, .45f, a) : new Color(1f, 1f, 1f, a);
                Label(new Rect(20f, H * .19f - (t > 1.1f ? (t - 1.1f) * 40f : 0f), W - 40f, 120f), toast, 46, c, true, TextAnchor.UpperCenter, 3);
            }
        }

        void Ride(Game g, Sim s)
        {
            Label(new Rect(20f, 10f, 400f, 70f), Mathf.FloorToInt(s.score).ToString("N0"), 58, Ink); Label(new Rect(22f, 72f, 200f, 40f), "x" + s.Mult, 30, Sun);
            GUI.DrawTexture(new Rect(W - 152f, 16f, 132f, 37f), boards[Mathf.Clamp(s.lives, 0, 3)]); Label(new Rect(W - 260f, 56f, 240f, 30f), "Set " + s.set + ", " + s.Feet + " ft", 20, Ink, false, TextAnchor.UpperRight);
            float tw = Mathf.Min(300f, W * .34f), tx = W / 2f - tw / 2f, ty = g.touch ? 92f : H - 34f;
            Label(new Rect(tx - 130f, ty - 7f, 120f, 26f), "Foam ball", 18, Ink, false, TextAnchor.UpperRight); Label(new Rect(tx + tw + 10f, ty - 7f, 120f, 26f), "Open face", 18, Ink);
            Box(new Rect(tx, ty, tw, 12f), new Color(Deep.r, Deep.g, Deep.b, .8f), 6f); Box(new Rect(tx, ty, tw * .09f, 12f), Color.white, 6f); Box(new Rect(tx + tw * .09f, ty, tw * .36f, 12f), Sun, 0f);
            Box(new Rect(tx + tw * Mathf.Clamp01((s.lead - 2f) / 35f) - 4f, ty - 6f, 8f, 24f), Red, 4f);
            if (s.mode != Mode.Play) return;
            foreach (Shark k in s.sharks) if (k.warn && !k.stomped)
            {
                bool meg = k.kind == Kind.Meg; Vector3 p = g.cam.WorldToScreenPoint(k.p + k.n * (meg ? 5f : 2.4f)); if (p.z < 0f) continue;
                float size = (meg ? 74f : 44f) * (1f + .12f * Mathf.Sin(s.time * 16f)), x = Mathf.Clamp(p.x / scale, 30f, W - 30f), y = Mathf.Clamp(H - p.y / scale, 90f, H - 60f);
                Box(new Rect(x - size / 2f, y - size / 2f, size, size), Red, size / 2f); Box(new Rect(x - size / 2f + 4f, y - size / 2f + 4f, size - 8f, size - 8f), new Color(.55f, .04f, .04f, .8f), size / 2f);
                GUI.Label(new Rect(x - size / 2f, y - size / 2f, size, size), "!", Style((int)(size * .7f), false, TextAnchor.MiddleCenter));
            }
            if (g.touch) { Box(new Rect(W - 180f, H - 180f, 150f, 150f), new Color(Red.r, Red.g, Red.b, .85f), 75f); GUI.Label(new Rect(W - 180f, H - 180f, 150f, 150f), "Jump", Style(34, false, TextAnchor.MiddleCenter)); }
        }

        void Menu(Game g, Sim s)
        {
            Box(new Rect(0f, 0f, W, H), new Color(Deep.r, Deep.g, Deep.b, .35f), 0f); Box(new Rect(0f, 0f, Mathf.Min(W, 540f), H), new Color(Deep.r, Deep.g, Deep.b, .55f), 0f);
            float x = 50f, y = Mathf.Max(20f, H / 2f - 270f), w = Mathf.Min(440f, W - 100f); bool paused = s.mode == Mode.Pause;
            string head = "Jawbreak", line = "A forty foot wave is closing behind you, and everything living in it is hungry.";
            if (paused) { head = "Paused"; line = "The sharks will wait."; }
            else if (g.played)
            {
                switch (s.cause)
                {
                    case Kind.Leaper: head = "Swallowed"; line = "It came straight out of the wall."; break;
                    case Kind.Chaser: head = "Chewed up"; line = "It had been behind you the whole time."; break;
                    case Kind.Meg: head = "One bite"; line = "The megalodon barely noticed you."; break;
                    case Kind.Foam: head = "Washed out"; line = "The foam ball swallowed you, and the sharks did the rest."; break;
                    default: head = "Eaten"; line = "A great white met you head on."; break;
                }
            }
            Label(new Rect(x, y, W - x, 130f), head, head == "Jawbreak" ? 96 : 72, Ink, true, TextAnchor.UpperLeft, 5); y += 130f;
            Label(new Rect(x, y, w, 64f), line, 24, Ink); y += 70f;
            if (g.played && !paused)
            {
                string[] stats = { g.newBest ? "New best" : "Score", Mathf.FloorToInt(s.score).ToString("N0"), "Best", g.best.ToString("N0"), "Set reached", s.set.ToString(), "Sharks stomped", s.stomps.ToString(), "Barrel time", s.barrel.ToString("0.0") + "s" };
                for (int i = 0; i < 5; i++) { float cx = x + i % 3 * (w / 3f), cy = y + i / 3 * 66f; Box(new Rect(cx, cy, w / 3f - 14f, 3f), Ink, 0f); Label(new Rect(cx, cy + 6f, w / 3f, 24f), stats[i * 2], 17, Ink); Label(new Rect(cx, cy + 24f, w / 3f, 40f), stats[i * 2 + 1], 32, Ink); }
                y += 140f;
            }
            if (Button(new Rect(x, y, 210f, 62f), paused ? "Keep surfing" : g.played ? "Paddle back out" : "Paddle in", 28, Red)) { if (paused) g.Pause(); else g.Begin(); }
            y += 82f;
            string help = g.touch ? "Drag left or right to climb and drop\nDrag up to pump, down to stall into the barrel\nTap Jump to clear a fin" : "Left and right: climb and drop\nUp: pump for speed      Down: stall into the barrel\nSpace: jump      P: pause";
            Label(new Rect(x, y, w, 80f), help, 20, Ink); y += 88f;
            Label(new Rect(x, y, w, 80f), "Land on a shark to stomp it. Dodge the dark shadows before they breach. Three bites and you are lunch.", 18, Ink);
            Color dim = new Color(Deep.r, Deep.g, Deep.b, .8f);
            if (Button(new Rect(W - 330f, H - 58f, 140f, 44f), g.muted ? "Sound off" : "Sound on", 18, dim)) g.Mute();
            if (Button(new Rect(W - 180f, H - 58f, 160f, 44f), g.high ? "Graphics: high" : "Graphics: fast", 18, dim)) g.SetGraphics(!g.high);
        }
    }
}
