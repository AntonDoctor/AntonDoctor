// Models grown from curves: shark, surfer, board, gulls and island.
#pragma once
#include "JawMath.h"
#include <functional>
#include <vector>

namespace jaw
{
	struct Shape
	{
		using At = std::function<V3(float, float)>;
		using Paint = std::function<V3(const V3&, float)>;
		std::vector<V3> P, N, C;   // point, normal, linear colour
		std::vector<float> T;      // u, v pairs
		std::vector<int> I;        // counter clockwise seen from outside

		static Shape loft(int nu, int nv, bool closed, const At& at, const Paint& paint = nullptr);
		static Shape wing(float span, const std::function<float(float)>& chord, const std::function<float(float)>& sweep, float thick, const Paint& paint);
		static Shape ball(float rx, float ry, float rz, const V3& color);
		Shape& place(float px, float py, float pz, float rx = 0.f, float rz = 0.f, float k = 1.f);
		Shape& rotateY(float a);
		Shape& add(const Shape& o);
		void smoothNormals();
	};
	float curve(const std::vector<float>& k, float x); // smooth curve through x, value pairs
	float noise(float x, float y, int n);              // tileable gradient noise, n cells up to 64
	float noiseOn(const V3& p, float f);

	namespace models
	{
		constexpr float Hinge = 1.38f;
		Shape sharkBody();
		Shape sharkJaw(bool upper); // origin at the hinge
		Shape sharkThroat();
		void rail(int i, int lives, float& beach, float& wave); // half widths of the board at step 0..90
		Shape board(int lives);
		Shape gullWing(float side);
		Shape gullBody();
		Shape island();
		Shape ring();
	}

	/// The surfer as a list of parts. Meshes are made once; pose() places them every frame.
	class Surfer
	{
	public:
		Surfer();
		std::vector<Shape> meshes;
		struct Part { int mesh; Pose pose; };
		std::vector<Part> parts;
		void pose(float crouch, float lean, float arms, float t); // relative to the board
	private:
		void limb(int at, const V3& a, const V3& b);
	};
}
