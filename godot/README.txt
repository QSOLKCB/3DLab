3D Lab · Godot model viewer
==========================

Extract the ZIP before opening project.godot with Godot 4.5 or newer.
Press F5 to preview Kite. Drag a local GLB onto the running window to
preview a model or scene. Use the mouse wheel to zoom, drag to orbit,
Space to spin and R to reset the view.

For example, export a Model GLB in 3D Lab and drop it on the viewer.
The dimensions above the preview are the world-space bounds in metres.
The viewer supplies its own lights and camera. Uncompressed animation clips
play automatically. Press P to pause and resume or C to change clips.
Try animation.glb, skin.glb and morph.glb from the examples directory.
For Meshopt, use Model studio → Export → Uncompressed GLB to keep clips.
For Draco, open the original GLB in the browser’s Model studio
and choose Export → Current pose GLB. Drop that uncompressed copy here.
Keep resources embedded. The viewer refuses linked files.
Game logic, HUD elements, shader effects and sound stay in 3D Lab.

To check a model from a terminal, run the following from this directory.

godot --headless --path . -- /absolute/path/to/model.glb
