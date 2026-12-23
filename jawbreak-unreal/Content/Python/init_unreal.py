# Unreal runs this file when the editor starts.
import unreal

_handle = None


def _when_ready(_delta):
    global _handle
    if unreal.AssetRegistryHelpers.get_asset_registry().is_loading_assets():
        return
    unreal.unregister_slate_post_tick_callback(_handle)
    import jaw_setup
    jaw_setup.build()


_handle = unreal.register_slate_post_tick_callback(_when_ready)
