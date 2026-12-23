// Plain C++ with no Unreal types, so the game itself can be compiled and tested anywhere.
// Axes in here: x = forward down the line, y = up, z = toward the beach. Units are metres.
#pragma once
#include <algorithm>
#include <cmath>
#include <random>

namespace jaw
{
	constexpr float Pi = 3.14159265f;
	constexpr float Tau = 6.28318531f;

	struct V3
	{
		float x = 0.f, y = 0.f, z = 0.f;
		V3() = default;
		V3(float ax, float ay, float az) : x(ax), y(ay), z(az) {}
		V3 operator+(const V3& o) const { return V3(x + o.x, y + o.y, z + o.z); }
		V3 operator-(const V3& o) const { return V3(x - o.x, y - o.y, z - o.z); }
		V3 operator-() const { return V3(-x, -y, -z); }
		V3 operator*(float k) const { return V3(x * k, y * k, z * k); }
		V3& operator+=(const V3& o) { x += o.x; y += o.y; z += o.z; return *this; }
	};
	inline V3 operator*(float k, const V3& v) { return v * k; }
	inline float dot(const V3& a, const V3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
	inline V3 cross(const V3& a, const V3& b) { return V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
	inline float length(const V3& a) { return std::sqrt(dot(a, a)); }
	inline V3 unit(const V3& a) { const float l = length(a); return l > 1e-9f ? a * (1.f / l) : V3(0.f, 1.f, 0.f); }

	inline float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
	inline float mix(float a, float b, float t) { return a + (b - a) * t; }
	inline V3 mix(const V3& a, const V3& b, float t) { return a + (b - a) * t; }
	/// Smooth step that also works with a greater than b.
	inline float smooth(float a, float b, float v) { const float t = clampf((v - a) / (b - a), 0.f, 1.f); return t * t * (3.f - 2.f * t); }
	inline float power(float a, float b) { return std::pow(std::max(0.f, a), b); }

	/// An orientation: where forward, up and side end up.
	struct Basis
	{
		V3 f{1.f, 0.f, 0.f}, u{0.f, 1.f, 0.f}, s{0.f, 0.f, 1.f};
		V3 turn(const V3& v) const { return f * v.x + u * v.y + s * v.z; }
		Basis operator*(const Basis& o) const { Basis r; r.f = turn(o.f); r.u = turn(o.u); r.s = turn(o.s); return r; }
	};
	inline Basis look(const V3& forward, const V3& up)
	{
		Basis b; b.f = unit(forward);
		V3 hint = up; if (std::fabs(dot(b.f, unit(up))) > .995f) hint = std::fabs(b.f.y) > .7f ? V3(1.f, 0.f, 0.f) : V3(0.f, 1.f, 0.f);
		b.s = unit(cross(b.f, hint)); b.u = cross(b.s, b.f); return b;
	}
	inline Basis yaw(float a) { Basis b; b.f = V3(std::cos(a), 0.f, std::sin(a)); b.s = V3(-std::sin(a), 0.f, std::cos(a)); return b; }     // forward toward side
	inline Basis pitch(float a) { Basis b; b.f = V3(std::cos(a), std::sin(a), 0.f); b.u = V3(-std::sin(a), std::cos(a), 0.f); return b; }    // nose up
	inline Basis roll(float a) { Basis b; b.s = V3(0.f, std::sin(a), std::cos(a)); b.u = V3(0.f, std::cos(a), -std::sin(a)); return b; }     // beach side up

	struct Pose { V3 p; Basis b; V3 scale{1.f, 1.f, 1.f}; };

	struct Dice
	{
		std::mt19937 gen{std::random_device{}()};
		float range(float a, float b) { return a + (b - a) * std::uniform_real_distribution<float>(0.f, 1.f)(gen); }
		int below(int n) { return std::min(n - 1, static_cast<int>(range(0.f, static_cast<float>(n)))); }
	};
}
