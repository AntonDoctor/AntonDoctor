using UnityEngine;
using static Jawbreak.K;

namespace Jawbreak
{
    /// <summary>Starts itself when Play is pressed, builds the whole world in code and runs it.</summary>
    public class Game : MonoBehaviour
    {
        public static readonly Vector3 SunDir = V(.86f, .2f, .42f).normalized;

        public readonly Sim sim = new Sim();
        [HideInInspector] public Camera cam;
        [HideInInspector] public bool played, newBest, muted, high = true, touch;
        [HideInInspector] public int best;

        Water water; Surfer surfer; Fx fx; Sound sound; Hud hud; Film film; Light sun, fill;
        readonly SharkRig[] rigs = new SharkRig[Sim.MaxSharks];
        Transform spare; readonly Transform[] gulls = new Transform[9]; readonly float[] gullSeed = new float[9];
        Vector3 camP = V(-9f, 5f, 8f), camL = V(8f, 3f, 0f), camU = Vector3.up, stickFrom; int stickId = -1, shownLives = -1; Vector2 stick;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            foreach (Camera c in Camera.allCameras) c.gameObject.SetActive(false);
            new GameObject("Jawbreak").AddComponent<Game>();
        }

        public static Transform Piece(string name, Transform parent, Mesh mesh, Material mat, bool shadows)
        {
            var go = new GameObject(name); go.transform.SetParent(parent, false); go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var r = go.AddComponent<MeshRenderer>(); r.sharedMaterial = mat; r.receiveShadows = shadows; r.shadowCastingMode = shadows ? UnityEngine.Rendering.ShadowCastingMode.On : UnityEngine.Rendering.ShadowCastingMode.Off;
            return go.transform;
        }

        static Material Mat(string shader)
        {
            var s = Resources.Load<Shader>("Jawbreak/" + shader); if (s == null) Debug.LogError("Jawbreak: shader '" + shader + "' is missing from Resources/Jawbreak.");
            return new Material(s);
        }

        void Awake()
        {
            Application.targetFrameRate = 120; Application.runInBackground = false;
            GraphicsSettingsSetup();
            Texture2D ripple = Bake.Ripple(), foam = Bake.Foam(), skinTex = Bake.Skin(); Vector4 sunRight = new Vector4(SunDir.z, SunDir.y, SunDir.x, 0f); // shaders use forward, up, side
            Shader.SetGlobalVector("_JawSun", sunRight); Shader.SetGlobalTexture("_JawFoam", foam); Shader.SetGlobalTexture("_JawRipple", ripple);

            var cg = new GameObject("Camera"); cg.transform.SetParent(transform, false); cam = cg.AddComponent<Camera>(); cg.AddComponent<AudioListener>();
            cam.nearClipPlane = .1f; cam.farClipPlane = 5000f; cam.allowHDR = true; cam.allowMSAA = true; cam.renderingPath = RenderingPath.Forward; cam.clearFlags = CameraClearFlags.Skybox;
            film = cg.AddComponent<Film>(); film.material = Mat("Film"); film.sun = SunDir;
            RenderSettings.skybox = Mat("Sky"); RenderSettings.fog = false; RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = Linear(.27f, .35f, .45f); RenderSettings.ambientEquatorColor = Linear(.32f, .27f, .23f); RenderSettings.ambientGroundColor = Linear(.01f, .11f, .12f);
            RenderSettings.defaultReflectionMode = UnityEngine.Rendering.DefaultReflectionMode.Skybox; RenderSettings.reflectionIntensity = .8f; DynamicGI.UpdateEnvironment();

            sun = Lamp("Sun", new Color(1f, .74f, .48f), 1.75f, -SunDir); sun.shadows = LightShadows.Soft; sun.shadowBias = .03f; sun.shadowNormalBias = .3f;
            fill = Lamp("Sky fill", new Color(.62f, .82f, 1f), .75f, -V(-1f, .9f, .6f));

            Material swim = Mat("Skin"), skin = Mat("Skin"), body = Mat("Skin"), gloss = Mat("Skin"), plain = Mat("Plain");
            swim.mainTexture = skin.mainTexture = skinTex; swim.SetFloat("_SwimAmount", 1f); swim.SetFloat("_Smooth", .42f); skin.SetFloat("_Smooth", .42f); body.SetFloat("_Smooth", .5f); gloss.SetFloat("_Smooth", .82f);

            water = new Water(transform, Mat("Water")); surfer = new Surfer(transform, body, gloss); sound = new Sound(gameObject);
            Material drops = Mat("Spray"); drops.SetFloat("_Drops", 1f); fx = new Fx(transform, water, sound, Mat("Spray"), drops, Mat("Sheet"));
            Mesh b = Models.SharkBody(), top = Models.SharkJaw(true), low = Models.SharkJaw(false), throat = Models.SharkThroat();
            for (int i = 0; i < rigs.Length; i++) rigs[i] = new SharkRig(transform, b, top, low, throat, swim, skin);
            Piece("Island", transform, Models.Island(), plain, false);
            Mesh wl = Models.GullWing(1f), wr = Models.GullWing(-1f), gb = Models.GullBody();
            for (int i = 0; i < gulls.Length; i++)
            {
                gulls[i] = new GameObject("Gull").transform; gulls[i].SetParent(transform, false); gulls[i].localScale = Vector3.one * 1.5f; gullSeed[i] = Rand(0f, 100f);
                Piece("Wing", gulls[i], wl, body, false); Piece("Wing", gulls[i], wr, body, false); Piece("Body", gulls[i], gb, body, false);
            }
            spare = new GameObject("Spare board").transform; spare.SetParent(transform, false); Piece("Board", spare, surfer.FullBoard, gloss, true).localScale = Vector3.one * 1.25f; Piece("Ring", spare, Models.Ring(1.6f, .035f, new Vector3(3f, 1.9f, .8f), true), plain, false);

            hud = new Hud(); sim.onToast = hud.Toast; sim.onEvent = (e, p, n, size) => fx.On(e, p, n, size, surfer.root.localPosition);
            best = PlayerPrefs.GetInt("jawbreak-best", 0); muted = PlayerPrefs.GetInt("jawbreak-muted", 0) == 1; AudioListener.volume = muted ? 0f : 1f; touch = Application.isMobilePlatform;
            SetGraphics(PlayerPrefs.GetInt("jawbreak-high", touch ? 0 : 1) == 1);
            for (int i = 0; i < 40; i++) sim.Step(.03f);
            Shark s = sim.Spawn(Kind.Cruiser); if (s != null) { s.x = 60f; s.u = .3f; }
        }

        static void GraphicsSettingsSetup() { UnityEngine.Rendering.GraphicsSettings.lightsUseLinearIntensity = true; }

        static Color Linear(float r, float g, float b) { return new Color(r, g, b, 1f).gamma; }

        Light Lamp(string name, Color c, float power, Vector3 dir)
        {
            var go = new GameObject(name); go.transform.SetParent(transform, false); go.transform.rotation = Quaternion.LookRotation(dir); var l = go.AddComponent<Light>();
            l.type = LightType.Directional; l.color = c.gamma; l.intensity = power; l.renderMode = LightRenderMode.ForcePixel; return l;
        }

        public void SetGraphics(bool on)
        {
            high = on; QualitySettings.antiAliasing = on ? 4 : 0; QualitySettings.vSyncCount = 1; QualitySettings.shadows = on ? ShadowQuality.All : ShadowQuality.Disable;
            QualitySettings.shadowDistance = 60f; QualitySettings.shadowResolution = ShadowResolution.VeryHigh; QualitySettings.anisotropicFiltering = AnisotropicFiltering.Enable; QualitySettings.pixelLightCount = 2;
            film.rays = on; PlayerPrefs.SetInt("jawbreak-high", on ? 1 : 0);
        }
        public void Mute() { muted = !muted; AudioListener.volume = muted ? 0f : 1f; PlayerPrefs.SetInt("jawbreak-muted", muted ? 1 : 0); }
        public void Begin() { fx.Reset(); stickId = -1; stick = Vector2.zero; played = true; newBest = false; sim.Begin(); }
        public void Pause() { if (sim.mode == Mode.Play) sim.mode = Mode.Pause; else if (sim.mode == Mode.Pause) sim.mode = Mode.Play; }
        void OnApplicationFocus(bool focus) { if (!focus && sim.mode == Mode.Play) Pause(); }
        void OnApplicationPause(bool paused) { if (paused && sim.mode == Mode.Play) Pause(); }

        static float Key(KeyCode a, KeyCode b) { return Input.GetKey(a) || Input.GetKey(b) ? 1f : 0f; }

        void ReadInput()
        {
            float x = Key(KeyCode.RightArrow, KeyCode.D) - Key(KeyCode.LeftArrow, KeyCode.A), y = Key(KeyCode.UpArrow, KeyCode.W) - Key(KeyCode.DownArrow, KeyCode.S);
            bool press = Input.GetKeyDown(KeyCode.Space) || Input.GetKeyDown(KeyCode.JoystickButton0); float reach = Screen.height * .075f; bool held = false;
            for (int i = 0; i < Input.touchCount; i++)
            {
                Touch t = Input.GetTouch(i); touch = true;
                if (t.phase == TouchPhase.Began) { if (hud.JumpArea.Contains(t.position)) press = true; else if (stickId < 0) { stickId = t.fingerId; stickFrom = t.position; } }
                if (t.fingerId != stickId) continue;
                if (t.phase == TouchPhase.Ended || t.phase == TouchPhase.Canceled) continue;
                held = true; Vector2 d = t.position - (Vector2)stickFrom; stick = new Vector2(Clamp(d.x / reach, -1f, 1f), Clamp(d.y / reach, -1f, 1f));
                if (Mathf.Abs(d.x) > reach) stickFrom.x = t.position.x - Mathf.Sign(d.x) * reach; if (Mathf.Abs(d.y) > reach) stickFrom.y = t.position.y - Mathf.Sign(d.y) * reach;
            }
            if (!held) { stickId = -1; stick = Vector2.zero; }
            sim.steer = Clamp(x + stick.x, -1f, 1f); sim.pump = Clamp(y + stick.y, -1f, 1f);
            if (Input.GetKeyDown(KeyCode.P) || Input.GetKeyDown(KeyCode.Escape)) Pause();
            if (Input.GetKeyDown(KeyCode.M)) Mute();
            if (Input.GetKeyDown(KeyCode.G)) SetGraphics(!high);
            if (sim.mode == Mode.Play) { if (press) sim.wantJump = .15f; }
            else if (press || Input.GetKeyDown(KeyCode.Return)) { if (sim.mode == Mode.Menu) Begin(); else if (sim.mode == Mode.Pause) Pause(); }
        }

        void Update()
        {
            ReadInput(); float real = Mathf.Min(Time.unscaledDeltaTime, .1f); sound.Tick(sim, real);
            if (sim.mode == Mode.Pause) return;
            float dt = real;
            if (sim.mode == Mode.Dead) { sim.deadTime += real; dt *= .3f; if (sim.deadTime > 1.7f) Over(); }
            else if (fx.slow > 0f) { fx.slow -= real; if (sim.mode == Mode.Play) dt *= .42f; }
            for (float left = dt; left > 0f; left -= .034f) sim.Step(Mathf.Min(left, .034f));
            Show(dt);
        }

        void Over()
        {
            sim.mode = Mode.Menu; newBest = sim.score > best;
            if (newBest) { best = Mathf.FloorToInt(sim.score); PlayerPrefs.SetInt("jawbreak-best", best); PlayerPrefs.Save(); }
        }

        void Show(float dt)
        {
            Vector3 p, n, up; sim.Surf(0f, sim.u, out p, out n, out up); float curl = sim.CurlAt(0f), k = 1f - Mathf.Exp(-dt * 7f), t = sim.time;
            // surfer
            Vector3 at = p + n * (sim.h + .08f) + Vector3.up * sim.h * .25f, fwd = Vector3.forward + up * sim.vu * .75f; if (sim.air) fwd += n * Clamp(sim.vh * .035f, -.4f, .4f);
            Vector3 top = n * .82f + Vector3.up * .18f - up * sim.lean * .45f; bool blink = sim.mode == Mode.Play && sim.safe > 0f && sim.lives < 3 && Mathf.Sin(t * 40f) > .3f;
            surfer.root.localPosition = at; surfer.root.localScale = Vector3.one * 1.5f; surfer.root.localRotation = Quaternion.LookRotation(fwd, top) * Quaternion.Euler(0f, -sim.spin * Mathf.Rad2Deg, 0f);
            surfer.root.gameObject.SetActive(sim.mode != Mode.Dead && !blink);
            float lean = Mathf.Abs(sim.lean); surfer.Pose(sim.air ? .75f : .35f + lean * .4f + (sim.pump > 0f && sim.mode == Mode.Play ? .25f : 0f) + (sim.lead < 16f ? .25f : 0f), sim.lean, sim.air ? 1f : .35f + lean * .4f, t);
            if (shownLives != sim.lives) { shownLives = sim.lives; surfer.SetBoard(sim.lives); }
            // sharks, pickup, birds
            for (int i = 0; i < rigs.Length; i++) if (i < sim.sharks.Count) rigs[i].Show(sim.sharks[i]); else rigs[i].Hide();
            spare.gameObject.SetActive(sim.spareOn);
            if (sim.spareOn) { Vector3 q, qn, qt; sim.Surf(sim.spareX, sim.spareU, out q, out qn, out qt); spare.localPosition = q + qn * 1.3f; spare.localRotation = Quaternion.LookRotation(Vector3.forward, qn); spare.GetChild(0).localRotation = Quaternion.Euler(0f, t * 170f, 0f); }
            for (int i = 0; i < gulls.Length; i++)
            {
                float g = gullSeed[i], r = 8f + g * 7.1f % 14f, w = .15f + g * 3.3f % .15f, a = t * w + g, f = Mathf.Sin(t * (6f + g % 3f) + i) * (Mathf.Sin(t * .7f + i * 2f) > -.2f ? 32f : 6f) + 7f;
                gulls[i].localPosition = V(45f + g * 13f % 75f + Mathf.Cos(a) * r, 17f + g * 5f % 17f + Mathf.Sin(a * 2f) * 3f, 5f + g * 11f % 55f + Mathf.Sin(a) * r);
                gulls[i].localRotation = Quaternion.LookRotation(V(-Mathf.Sin(a), 0f, Mathf.Cos(a)), Vector3.up); gulls[i].GetChild(0).localRotation = Quaternion.Euler(0f, 0f, f); gulls[i].GetChild(1).localRotation = Quaternion.Euler(0f, 0f, -f);
            }
            fx.Tick(sim, dt, at); water.Tick(sim, dt, p);
            // light turns green and dim inside the tube
            sun.intensity = Mix(1.75f, .75f, curl); fill.intensity = Mix(.75f, 1.25f, curl); fill.color = Linear(Mix(.62f, .22f, curl), Mix(.82f, .95f, curl), Mix(1f, .82f, curl));
            // camera rides behind, tucked inside the barrel
            float tube = sim.CurlAt(-8f), tall = Screen.width < Screen.height ? 1.25f : 1f; Vector3 b, bn, bt; sim.Surf(-8.2f, Clamp(sim.u, -.1f, .9f), out b, out bn, out bt);
            Vector3 want = b + bn * Mix(3.6f, 2.9f, tube) * tall + V(-1.2f * tall, .9f, Mix(2.4f, .6f, tube)); want.y = Mathf.Max(want.y, 2.2f);
            camP = Vector3.Lerp(camP, want, k); camL = Vector3.Lerp(camL, p + n * (1.3f + sim.h * .4f) + V(9f, .5f, 0f), k); camU = Vector3.Lerp(camU, Vector3.up + n * .35f, k);
            float sh = fx.shake * .45f + Smooth(12f, 5f, sim.lead) * .07f; Vector3 eye = camP + new Vector3(Rand(-sh, sh), Rand(-sh, sh), 0f);
            cam.transform.localPosition = eye; cam.transform.localRotation = Quaternion.LookRotation(camL - eye, camU.normalized + V(0f, 0f, sim.lean * .17f + (sim.air ? Mathf.Sin(sim.spin) * .06f : 0f)));
            float fov = (tall > 1f ? 84f : 68f) + (sim.speed - 25f) * .7f + fx.rush * 5f - (fx.slow > 0f ? 5f : 0f); cam.fieldOfView += (fov - cam.fieldOfView) * k;
            film.wet = fx.wet; film.rush = fx.rush; film.flash = fx.flash; film.hurt = sim.mode == Mode.Dead ? .8f : fx.hurt; film.foam = sim.mode == Mode.Play ? Smooth(12f, 5f, sim.lead) : 0f;
        }

        void OnGUI() { hud.Draw(this); }
    }
}
