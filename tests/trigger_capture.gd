extends SceneTree
## Run against the extracted scripted game. Exercise T twice without waiting
## 96 seconds or tying the simulated ticks to desktop frame pacing.
func _initialize() -> void:
    capture.call_deferred()

func capture() -> void:
    var game := load("res://game.tscn").instantiate() as Node
    root.add_child(game)
    game.set_physics_process(false)
    var key := InputEventKey.new()
    key.keycode = KEY_T
    key.pressed = true
    for pass_number in 2:
        game._unhandled_input(key)
        assert(game.hud.demo and game.run.triggers)
        for i in 5790:
            game._physics_process(1.0/120)
            if pass_number == 0 and i == 214:
                for j in 3: await RenderingServer.frame_post_draw
                assert(root.get_texture().get_image().save_png("res://../checkpoint.png") == OK)
        assert(game.run.complete and game.hud.status == "Browser replay matched")
        assert(game.run.triggers.events.size() == 13)
    print(RenderingServer.get_video_adapter_name(), " ", root.size)
    quit()
