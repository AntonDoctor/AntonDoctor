"""Creates the game's textures and materials the first time the project opens.

Run again after changing a file in Shaders/ by typing this in the Output Log's Python box:
    import jaw_setup; jaw_setup.build(True)
"""
import os
import unreal

FOLDER = "/Game/Jawbreak"
ROOT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
MEL = unreal.MaterialEditingLibrary
MP = unreal.MaterialProperty
FLOAT = {1: unreal.CustomMaterialOutputType.CMOT_FLOAT1, 2: unreal.CustomMaterialOutputType.CMOT_FLOAT2, 3: unreal.CustomMaterialOutputType.CMOT_FLOAT3}


def path(name):
    return "{0}/{1}".format(FOLDER, name)


def exists(name):
    return unreal.EditorAssetLibrary.does_asset_exist(path(name))


def import_texture(name):
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", os.path.join(ROOT, "SourceArt", name + ".png"))
    task.set_editor_property("destination_path", FOLDER)
    task.set_editor_property("destination_name", name)
    task.set_editor_property("automated", True)
    task.set_editor_property("replace_existing", True)
    task.set_editor_property("save", False)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    texture = unreal.load_asset(path(name))
    if texture is None:
        raise RuntimeError("could not import " + name)
    # these hold numbers rather than colours
    texture.set_editor_property("srgb", False)
    texture.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP)
    unreal.EditorAssetLibrary.save_loaded_asset(texture)


class Graph:
    """Small helper around one material."""

    def __init__(self, name, **settings):
        if exists(name):
            self.mat = unreal.load_asset(path(name))
            MEL.delete_all_material_expressions(self.mat)
        else:
            self.mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, FOLDER, unreal.Material, unreal.MaterialFactoryNew())
        for key, value in settings.items():
            self.mat.set_editor_property(key, value)
        self.row = 0

    def node(self, cls, **settings):
        self.row += 1
        expression = MEL.create_material_expression(self.mat, cls, -900 - 300 * (self.row % 3), self.row * 90)
        for key, value in settings.items():
            expression.set_editor_property(key, value)
        return expression

    def scalar(self, name, value=0.0):
        return self.node(unreal.MaterialExpressionScalarParameter, parameter_name=name, default_value=value)

    def vector(self, name, value=(0.0, 0.0, 0.0)):
        return self.node(unreal.MaterialExpressionVectorParameter, parameter_name=name, default_value=unreal.LinearColor(value[0], value[1], value[2], 1.0))

    def uv(self, index):
        return self.node(unreal.MaterialExpressionTextureCoordinate, coordinate_index=index)

    def texture(self, name):
        return self.node(unreal.MaterialExpressionTextureObject, texture=unreal.load_asset(path(name)), sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)

    def custom(self, code, size, inputs, extra=()):
        """An HLSL node. inputs: (name, node) pairs. extra: (name, size) pairs of further outputs."""
        pins = []
        for name, _ in inputs:
            pin = unreal.CustomInput()
            pin.set_editor_property("input_name", name)
            pins.append(pin)
        outs = []
        for name, width in extra:
            out = unreal.CustomOutput()
            out.set_editor_property("output_name", name)
            out.set_editor_property("output_type", FLOAT[width])
            outs.append(out)
        expression = self.node(unreal.MaterialExpressionCustom, output_type=FLOAT[size], inputs=pins, additional_outputs=outs, code=code)
        for name, source in inputs:
            self.link(source, expression, name)
        return expression

    def link(self, source, target, pin=""):
        output = ""
        if isinstance(source, tuple):
            source, output = source
        if not MEL.connect_material_expressions(source, output, target, pin):
            raise RuntimeError("{0}: could not connect pin '{1}'".format(self.mat.get_name(), pin))

    def out(self, source, prop, output=""):
        if not MEL.connect_material_property(source, output, prop):
            raise RuntimeError("{0}: could not connect {1} to {2}".format(self.mat.get_name(), output or "output", prop))

    def finish(self):
        MEL.recompile_material(self.mat)
        unreal.EditorAssetLibrary.save_loaded_asset(self.mat)


def shader(name):
    with open(os.path.join(ROOT, "Shaders", name + ".hlsl"), encoding="utf-8") as f:
        return f.read()


def water():
    g = Graph("M_Water", two_sided=True, blend_mode=unreal.BlendMode.BLEND_MASKED, shading_model=unreal.MaterialShadingModel.MSM_SUBSURFACE)
    inputs = [("UV%d" % i, g.uv(i)) for i in range(4)]
    inputs += [("Ripple", g.texture("T_Ripple")), ("Foam", g.texture("T_Foam")), ("CamP", g.vector("CamP"))]
    inputs += [(n, g.scalar(n, v)) for n, v in (("T", 0.0), ("Dist", 0.0), ("Flow", 0.0), ("L", 16.0), ("Touch", 0.0))]
    for i in range(4):
        inputs += [("RP%d" % i, g.vector("RP%d" % i)), ("RT%d" % i, g.scalar("RT%d" % i)), ("RS%d" % i, g.scalar("RS%d" % i, 1.0))]
    for i in range(8):
        inputs += [("SP%d" % i, g.vector("SP%d" % i, (0.0, -999.0, 0.0))), ("SS%d" % i, g.scalar("SS%d" % i, 1.0)), ("SD%d" % i, g.scalar("SD%d" % i, 1.0))]
    n = g.custom(shader("water"), 3, inputs, (("Glow", 3), ("Scatter", 3), ("Depth", 1), ("Rough", 1), ("Shine", 1), ("Bend", 3), ("Keep", 1)))
    glow = g.node(unreal.MaterialExpressionMultiply)
    g.link((n, "Glow"), glow, "A")
    g.link(g.scalar("GlowPower", 1.0), glow, "B")
    g.out(n, MP.MP_BASE_COLOR)
    g.out(glow, MP.MP_EMISSIVE_COLOR)
    for output, prop in (("Scatter", MP.MP_SUBSURFACE_COLOR), ("Depth", MP.MP_OPACITY), ("Rough", MP.MP_ROUGHNESS), ("Shine", MP.MP_SPECULAR), ("Bend", MP.MP_NORMAL), ("Keep", MP.MP_OPACITY_MASK)):
        g.out(n, prop, output)
    g.finish()


def skin():
    """Sharks, surfer, board, gulls and island. Vertex colours are the paint, stored as square roots."""
    g = Graph("M_Skin", two_sided=True)
    color = g.custom("return Paint * Paint * lerp(1.0, Texture2DSample(Detail, DetailSampler, UV0).r, DetailAmount);", 3,
                     [("Paint", g.node(unreal.MaterialExpressionVertexColor)), ("Detail", g.texture("T_Skin")), ("UV0", g.uv(0)), ("DetailAmount", g.scalar("DetailAmount"))])
    glow = g.node(unreal.MaterialExpressionMultiply)
    g.link(color, glow, "A")
    g.link(g.scalar("Glow"), glow, "B")
    swim = g.custom("float b = max(0.0, 1.1 - UV1.x); return float3(0.0, sin(Swim + UV1.x * 1.15) * b * b * 4.5 * SwimAmount, 0.0);", 3,
                    [("UV1", g.uv(1)), ("Swim", g.scalar("Swim")), ("SwimAmount", g.scalar("SwimAmount"))])
    turn = g.node(unreal.MaterialExpressionTransform, transform_source_type=unreal.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_LOCAL, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_WORLD)
    g.link(swim, turn)
    g.out(color, MP.MP_BASE_COLOR)
    g.out(glow, MP.MP_EMISSIVE_COLOR)
    g.out(g.scalar("Roughness", 0.45), MP.MP_ROUGHNESS)
    g.out(turn, MP.MP_WORLD_POSITION_OFFSET)
    g.finish()


def translucent(name, code, uvs, tint):
    g = Graph(name, two_sided=True, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_VOLUMETRIC_NON_DIRECTIONAL)
    n = g.custom(shader(code), 1, [("UV%d" % i, g.uv(i)) for i in range(uvs)] + [("Foam", g.texture("T_Foam"))], (("Tint", 3),) if tint else ())
    paint = (n, "Tint") if tint else g.custom("return Paint * Paint;", 3, [("Paint", g.node(unreal.MaterialExpressionVertexColor))])
    # drops light up when you look toward the sun through them
    glow = g.custom("return Paint * (0.10 + 1.6 * pow(saturate(dot(-normalize(View), Sun)), 4.0)) * Power;", 3,
                    [("Paint", paint), ("View", g.node(unreal.MaterialExpressionCameraVectorWS)), ("Sun", g.vector("Sun", (0.86, 0.42, 0.2))), ("Power", g.scalar("GlowPower", 1.0))])
    if tint:
        g.out(n, MP.MP_BASE_COLOR, "Tint")
    else:
        g.out(paint, MP.MP_BASE_COLOR)
    g.out(glow, MP.MP_EMISSIVE_COLOR)
    g.out(n, MP.MP_OPACITY)
    g.out(g.node(unreal.MaterialExpressionConstant, r=0.6), MP.MP_ROUGHNESS)
    g.finish()


def lens():
    """Water on the camera, speed blur and coloured edges."""
    g = Graph("M_Lens", material_domain=unreal.MaterialDomain.MD_POST_PROCESS)
    where = g.custom("return P.xy;", 2, [("P", g.node(unreal.MaterialExpressionScreenPosition))])
    bend = g.custom(shader("lens"), 2, [("V", where), ("T", g.scalar("T")), ("Wet", g.scalar("Wet")), ("Aspect", g.scalar("Aspect", 1.78))])
    rush = g.scalar("Rush")
    taps = []
    for i in range(8):
        at = g.custom("float2 mid = V - float2(0.47, 0.54); return saturate(V - Bend - mid * Rush * smoothstep(0.16, 0.75, length(mid)) * %.4f);" % (i / 8.0), 2, [("V", where), ("Bend", bend), ("Rush", rush)])
        tap = g.node(unreal.MaterialExpressionSceneTexture, scene_texture_id=unreal.SceneTextureId.PPI_POST_PROCESS_INPUT0)
        g.link(at, tap)
        taps.append(("C%d" % i, tap))
    code = """float3 c = (C0.rgb + C1.rgb + C2.rgb + C3.rgb + C4.rgb + C5.rgb + C6.rgb + C7.rgb) / 8.0;
c *= 1.0 + dot(Bend, float2(0.3, -1.0)) * 2.0 + Flash * 0.16;
float rim = length((V - 0.5) * float2(min(Aspect, 1.6), 1.0));
c = lerp(c, float3(0.92, 0.97, 0.96), saturate(FoamEdge) * smoothstep(0.25, 0.95, rim) * 0.8);
return lerp(c, float3(0.55, 0.01, 0.01), saturate(Bitten) * smoothstep(0.15, 0.9, rim) * 0.85);"""
    final = g.custom(code, 3, taps + [("V", where), ("Bend", bend), ("Aspect", g.scalar("Aspect", 1.78)), ("Flash", g.scalar("Flash")), ("FoamEdge", g.scalar("FoamEdge")), ("Bitten", g.scalar("Bitten"))])
    g.out(final, MP.MP_EMISSIVE_COLOR)
    g.finish()


def build(force=False):
    jobs = [("T_Ripple", lambda: import_texture("T_Ripple")), ("T_Foam", lambda: import_texture("T_Foam")), ("T_Skin", lambda: import_texture("T_Skin")),
            ("M_Water", water), ("M_Skin", skin), ("M_Spray", lambda: translucent("M_Spray", "spray", 3, False)), ("M_Sheet", lambda: translucent("M_Sheet", "sheet", 2, True)), ("M_Lens", lens)]
    failed = []
    for name, job in jobs:
        if exists(name) and not force:
            continue
        try:
            job()
            unreal.log("Jawbreak: made " + name)
        except Exception as error:  # keep going, so that one problem does not hide the others
            failed.append(name)
            unreal.log_error("Jawbreak: {0} failed: {1}".format(name, error))
            if exists(name):  # a half made asset would be mistaken for a finished one next time
                unreal.EditorAssetLibrary.delete_asset(path(name))
    if failed:
        unreal.log_error("Jawbreak: these are missing: " + ", ".join(failed))
    else:
        unreal.log("Jawbreak is ready. Press Play.")
