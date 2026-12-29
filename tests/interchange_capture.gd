extends SceneTree
## Run in the extracted viewer with a GLB or in Signal Rush with run.json.
func _initialize() -> void:
    capture.call_deferred()

func capture() -> void:
    var source := OS.get_cmdline_user_args()[0]
    var scene := load(ProjectSettings.get_setting("application/run/main_scene")).instantiate() as Node
    root.add_child(scene)
    if source.ends_with(".glb"):
        assert(scene.subject != null)
        if scene.player:
            scene.clip_index = scene.clips.find("Reach")
            assert(scene.clip_index >= 0)
            scene._play_clip()
            scene.player.pause()
            scene.player.seek(0.5, true)
    else:
        assert(scene.run.level.placements.size() == 10)
    for i in 5:
        await RenderingServer.frame_post_draw
    var image := root.get_texture().get_image()
    print(RenderingServer.get_video_adapter_name(), " ", image.get_size())
    assert(image.save_png(source+".png") == OK)
    quit()
