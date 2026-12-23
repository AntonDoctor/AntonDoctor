using UnityEngine;
using static Jawbreak.K;

namespace Jawbreak
{
    /// <summary>The surfer: body parts posed every frame with fixed bone lengths.</summary>
    public class Surfer
    {
        class Limb { public Transform bone, start, end; }

        public readonly Transform root;
        readonly Limb thighB, thighF, shinB, shinF, armB, armF, foreB, foreF;
        readonly Transform torso, head, handB, handF, footB, footF, leash;
        readonly MeshFilter board;
        readonly Mesh[] boards = new Mesh[4];
        public Mesh FullBoard { get { return boards[3]; } }

        public Surfer(Transform parent, Material skin, Material gloss)
        {
            root = new GameObject("Surfer").transform; root.SetParent(parent, false);
            for (int i = 1; i < 4; i++) boards[i] = Models.Board(i); boards[0] = boards[1];
            board = Game.Piece("Board", root, boards[3], gloss, true).GetComponent<MeshFilter>();
            Mesh suit = Models.Ball(Models.Suit), panel = Models.Ball(Models.Panel);
            Mesh thigh = Models.Muscle(Models.Suit, 0f, .112f, .3f, .108f, .7f, .080f, 1f, .064f), shin = Models.Muscle(Models.Suit, 0f, .062f, .28f, .071f, .6f, .052f, .88f, .036f, 1f, .040f);
            Mesh arm = Models.Muscle(Models.Panel, 0f, .066f, .35f, .058f, .75f, .044f, 1f, .041f), fore = Models.Muscle(Models.Suit, 0f, .042f, .25f, .046f, .7f, .031f, 1f, .024f);
            thighB = Make(thigh, suit, skin, .111f, .064f); thighF = Make(thigh, suit, skin, .111f, .064f);
            shinB = Make(shin, suit, skin, .063f, .038f); shinF = Make(shin, suit, skin, .063f, .038f);
            armB = Make(arm, panel, skin, .068f, .041f); armF = Make(arm, panel, skin, .068f, .041f);
            foreB = Make(fore, suit, skin, .041f, .025f); foreF = Make(fore, suit, skin, .041f, .025f);
            torso = Game.Piece("Torso", root, Models.Torso(), skin, true); head = Game.Piece("Head", root, Models.Head(), skin, true);
            Mesh hand = Models.Hand(), foot = Models.Foot();
            handB = Game.Piece("Hand", root, hand, skin, true); handF = Game.Piece("Hand", root, hand, skin, true);
            footB = Game.Piece("Foot", root, foot, skin, true); footF = Game.Piece("Foot", root, foot, skin, true);
            leash = Game.Piece("Leash", root, Models.Ring(.046f, .014f, Models.Panel, false), skin, true);
        }

        Limb Make(Mesh bone, Mesh ball, Material m, float a, float b)
        {
            var l = new Limb { bone = Game.Piece("Limb", root, bone, m, true), start = Game.Piece("Joint", root, ball, m, true), end = Game.Piece("Joint", root, ball, m, true) };
            l.start.localScale = Vector3.one * a; l.end.localScale = Vector3.one * b; return l;
        }

        static Quaternion Set(Limb l, Vector3 a, Vector3 b)
        {
            Vector3 d = a - b; Quaternion q = Quaternion.LookRotation(d, Mathf.Abs(Vector3.Dot(d.normalized, Vector3.up)) > .98f ? Vector3.forward : Vector3.up);
            l.bone.localPosition = (a + b) * .5f; l.bone.localRotation = q; l.bone.localScale = new Vector3(1f, 1f, d.magnitude); l.start.localPosition = a; l.end.localPosition = b; return q;
        }

        /// <summary>Where the knee or elbow goes for two bones of fixed length.</summary>
        static Vector3 Bend(Vector3 a, Vector3 b, float la, float lb, Vector3 hint)
        {
            Vector3 d = b - a; float l = Mathf.Min(d.magnitude, (la + lb) * .995f); d.Normalize();
            float x = (la * la - lb * lb + l * l) / (2f * l), h = Mathf.Sqrt(Mathf.Max(0f, la * la - x * x));
            return a + d * x + (hint - d * Vector3.Dot(hint, d)).normalized * h;
        }

        public void SetBoard(int lives) { board.sharedMesh = boards[Mathf.Clamp(lives, 0, 3)]; }

        public void Pose(float crouch, float lean, float arms, float t)
        {
            float sway = Mathf.Sin(t * 5f) * .03f;
            Vector3 hip = V(-.08f, .86f - crouch * .34f, -lean * .10f + .07f), neck = V(.12f + crouch * .16f, hip.y + .50f - crouch * .09f, hip.x - .08f - lean * .20f);
            Vector3 fb = V(-.50f, .13f, .03f), ff = V(.40f, .13f, -.02f), up = (neck - hip).normalized, across = V(-.38f, 0f, 1f).normalized;
            across = (across - up * Vector3.Dot(across, up)).normalized;
            torso.localPosition = hip; torso.localRotation = Quaternion.LookRotation(Vector3.Cross(across, up), up);
            Vector3 hb = hip + across * .075f + V(-.03f, .01f, 0f), hf = hip - across * .075f + V(.03f, .01f, 0f);
            Vector3 kb = Bend(hb, fb, .43f, .42f, V(.35f, .3f, -1f)), kf = Bend(hf, ff, .43f, .42f, V(.9f, .4f, -.7f));
            Set(thighB, hb, kb); Set(thighF, hf, kf); Set(shinB, kb, fb); Set(shinF, kf, ff);
            footB.localPosition = V(-.50f, .092f, .03f); footF.localPosition = V(.40f, .092f, -.02f); footB.localRotation = Quaternion.Euler(0f, -9f, 0f); footF.localRotation = Quaternion.Euler(0f, 31f, 0f); leash.localPosition = V(-.50f, .165f, .03f);
            Vector3 sb = neck + across * .165f - up * .075f, sf = neck - across * .165f - up * .075f;
            Vector3 wb = sb + V(-.22f, -.03f + arms * .20f + sway, .40f + lean * .06f), wf = sf + V(.30f, -.10f + arms * .24f - sway, -.34f + lean * .06f);
            Vector3 eb = Bend(sb, wb, .28f, .26f, V(-.3f, -1f, 0f)), ef = Bend(sf, wf, .28f, .26f, V(-.2f, -1f, 0f));
            Set(armB, sb, eb); Set(armF, sf, ef);
            handB.localRotation = Set(foreB, eb, wb); handB.localPosition = wb + (wb - eb).normalized * .03f; handF.localRotation = Set(foreF, ef, wf); handF.localPosition = wf + (wf - ef).normalized * .03f;
            head.localPosition = neck + up * .19f + V(.035f, .02f, 0f); head.localRotation = Quaternion.Euler(7f, (.12f - lean * .2f) * Mathf.Rad2Deg, lean * .12f * Mathf.Rad2Deg);
        }
    }

    /// <summary>What a shark looks like. One is lent to each shark in the game.</summary>
    public class SharkRig
    {
        public readonly Transform root;
        readonly Transform top, low;
        readonly Renderer body;
        readonly MaterialPropertyBlock block = new MaterialPropertyBlock();

        public SharkRig(Transform parent, Mesh bodyMesh, Mesh topMesh, Mesh lowMesh, Mesh throat, Material swim, Material skin)
        {
            root = new GameObject("Shark").transform; root.SetParent(parent, false);
            body = Game.Piece("Body", root, bodyMesh, swim, true).GetComponent<Renderer>(); Game.Piece("Throat", root, throat, skin, false);
            top = Game.Piece("Upper jaw", root, topMesh, skin, true); low = Game.Piece("Lower jaw", root, lowMesh, skin, true);
            top.localPosition = low.localPosition = V(Models.Hinge, 0f, 0f); root.gameObject.SetActive(false);
        }

        public Vector3 Show(Shark s)
        {
            root.gameObject.SetActive(true); root.localScale = Vector3.one * s.size;
            Vector3 p = s.p + s.n * (s.h * (s.kind == Kind.Meg ? 1f : s.size));
            float roll = Mathf.Sin(s.t * 3f + s.phase) * .12f, snap = s.open > .6f ? Mathf.Sin(s.t * 16f) * .1f : 0f;
            root.localPosition = p; root.localRotation = Quaternion.LookRotation(Vector3.forward * s.Dir + s.n * Clamp(s.climb * .13f, -1.1f, 1.1f), s.n + s.up * roll);
            top.localRotation = Quaternion.Euler(-(s.open * .45f + snap) * Mathf.Rad2Deg, 0f, 0f); low.localRotation = Quaternion.Euler((s.open * .72f + snap) * Mathf.Rad2Deg, 0f, 0f);
            block.SetFloat("_Swim", s.t * 9f + s.phase); body.SetPropertyBlock(block); return p;
        }
        public void Hide() { root.gameObject.SetActive(false); }
    }
}
