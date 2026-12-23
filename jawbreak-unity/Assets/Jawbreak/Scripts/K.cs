using UnityEngine;

namespace Jawbreak
{
    /// <summary>Small maths helpers. World axes: z = down the line (forward), y = up, x = toward the beach (side).</summary>
    public static class K
    {
        public const float Tau = Mathf.PI * 2f;

        /// <summary>Builds a Unity vector from forward, up and side amounts.</summary>
        public static Vector3 V(float forward, float up, float side) { return new Vector3(side, up, forward); }

        public static float Clamp(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
        public static float Mix(float a, float b, float t) { return a + (b - a) * t; }

        /// <summary>Smooth step that also works with a greater than b.</summary>
        public static float Smooth(float a, float b, float v)
        {
            float t = Clamp((v - a) / (b - a), 0f, 1f);
            return t * t * (3f - 2f * t);
        }

        public static float Rand(float a, float b) { return Random.Range(a, b); }
    }
}
