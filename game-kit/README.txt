3D Lab   /   005   /   SIGNAL RUSH
QSOL-IMC   ·   Apache 2.0

Extract the entire ZIP. Open project.godot in Godot 4.5+ and press F5.
Enter starts a run. Find the coloured relays, take the red flag once
all locks open, then get back to the green spawn. Gates stay open.
Lava, solid walls and locked cells block movement even during a jump.

WASD move   Mouse or IJKL look   Shift sprint   Space jump
Esc or P pause and resume   R restart   T replay the browser inputs

The game uses local primitives, the compiled map and movement settings in
run.json. Best times are local to this layout. Replays never set records.
Drop a Level-Edit le/1 JSON onto the standalone game window to change maps.
Plain maps use default settings and have no recorded comparison. Drop the
original run.json to restore it. Export plan/1 via the 3D Lab level editor.

Headless comparison from this directory
    godot --headless --path . -- --verify

This replays the 120 Hz inputs and checks gate and objective events,
movement, collisions and timing. A mismatch returns a nonzero exit code.
You can also append the absolute path to another exported run.json.

A run can include up to 256 snapped World Editor placements. Native boxes
approximate the browser scenery. The level rows determine collision. Plain
Level-Edit files have no scenery layer.

For kits with a trigger program, T also compares the ordered zone,
checkpoint and objective events in run.json at 120 Hz. These rules observe
the recorded route. They never change free play or execute project code.
