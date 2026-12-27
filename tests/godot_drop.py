"""Exercise native file drops from Thunar on a fresh, isolated X11 test display."""
from contextlib import ExitStack
from ctypes import CDLL, c_char_p, c_void_p
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
import time
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'build/desktop'
OUT.mkdir(parents=True, exist_ok=True)


def windows():
    return subprocess.check_output(['xwininfo','-root','-tree'], text=True)


def wait_for(test, message):
    for _ in range(150):
        if test():
            return
        time.sleep(.1)
    raise AssertionError(message)


def stop(process):
    if process.poll() is None:
        process.terminate()
        process.wait(timeout=10)


def snapshot(name):
    subprocess.run(['import','-window','root','-crop','1352x704+0+0',OUT/(name+'.png')], check=True)


def pixels(area):
    return subprocess.check_output(['import','-window','root','-crop',area,'-depth','8','rgb:-'])


def check():
    if os.getenv('LAB_TEST_DISPLAY') != os.getenv('DISPLAY') or not os.getenv('DISPLAY'):
        raise SystemExit('Use a private X server. See docs/DEVICES.md.')
    if not re.search(r'\b0 children\.',windows()):
        raise SystemExit('Refusing to send input to an occupied X display.')
    size = re.search(r'dimensions:\s+(\d+)x(\d+)',subprocess.check_output(['xdpyinfo'],text=True))
    if not size or int(size[1])<1352 or int(size[2])<704:
        raise SystemExit('Use an isolated display at least 1352 × 704.')
    x = CDLL('libX11.so.6')
    xt = CDLL('libXtst.so.6')
    x.XOpenDisplay.restype = c_void_p
    x.XOpenDisplay.argtypes = [c_char_p]
    display = c_void_p(x.XOpenDisplay(None))
    assert display.value

    def move(a,b):
        xt.XTestFakeMotionEvent(display,-1,int(a),int(b),0)
        x.XFlush(display)
        time.sleep(.025)

    def button(number,down):
        xt.XTestFakeButtonEvent(display,number,int(down),0)
        x.XFlush(display)
        time.sleep(.1)

    def drag(a,b,c=960,d=395):
        move(a,b)
        button(1,True)
        for i in range(1,21):
            move(a+(c-a)*i/20,b+(d-b)*i/20)
        time.sleep(.15)
        button(1,False)
        time.sleep(.5)

    def key(letter):
        code = x.XKeysymToKeycode(display,ord(letter))
        for down in (1,0):
            xt.XTestFakeKeyEvent(display,code,down,0)
            x.XFlush(display)
            time.sleep(.15)
        time.sleep(.25)

    with TemporaryDirectory(prefix='3DLab-') as temp, ExitStack() as stack:
        home = Path(temp)
        env = dict(os.environ, HOME=temp, XDG_CONFIG_HOME=str(home/'.config'),
                   XDG_CACHE_HOME=str(home/'.cache'), XDG_DATA_HOME=str(home/'.local/share'),
                   GSETTINGS_BACKEND='memory', GDK_BACKEND='x11', NO_AT_BRIDGE='1')
        env.pop('DBUS_SESSION_BUS_ADDRESS',None)
        with ZipFile(ROOT/'site/media/3DLab-Godot.zip') as z:
            z.extractall(home)
        folder = home/'Drop'
        folder.mkdir()
        files = [('animation.glb','animation',238,110,'Index stop'),
                 ('morph.glb','morph',375,110,'Hydraulics'),
                 ('skin.glb','skin',238,210,'Flex'),
                 ('Unsupported.glb','draco',375,210,None),
                 ('Rotor test 01.glb','animation',510,110,'Index stop')]
        for filename,source,_,_,clip in files:
            samples = home/'3DLab-Godot/examples' if clip else ROOT/'site/media'
            shutil.copyfile(samples/(source+'.glb'),folder/filename)
        log = OUT/'viewer.log'
        for args,path in [
            (['thunar',folder],OUT/'thunar.log'),
            (['godot','--display-driver','x11','--rendering-driver','opengl3','--audio-driver','Dummy',
              '--max-fps','20','--position','542,120','--resolution','810x584','--path',home/'3DLab-Godot'],log)
        ]:
            handle = stack.enter_context(path.open('w'))
            process = subprocess.Popen(args,stdout=handle,stderr=subprocess.STDOUT,env=env)
            stack.callback(stop,process)
        wait_for(lambda:'kite.glb' in log.read_text() and 'Drop - Thunar' in windows(),'Check viewer.log and thunar.log')
        win = int(re.search(r'(0x[0-9a-f]+) "3D Lab',windows())[1],16)
        x.XMoveResizeWindow(display,win,542,120,810,584)
        x.XRaiseWindow(display,win)
        x.XSetInputFocus(display,win,1,0)
        x.XFlush(display)
        time.sleep(.8)
        print(log.read_text().strip(),flush=True)
        body = '780x350+556+270'
        caption = '765x47+553+194'
        for filename,source,a,b,clip in files:
            if not clip:
                key('p')
                retained = pixels(body)
            previous = pixels(caption)
            log_before = log.stat().st_size
            drag(a,b)
            wait_for(lambda:pixels(caption)!=previous,filename+' did not change the window caption')
            snapshot(Path(filename).stem)
            if clip:
                wait_for(lambda:filename in log.read_text() and clip in log.read_text().split(filename)[-1],filename)
                assert filename in log.read_bytes()[log_before:].decode()
            else:
                assert log.stat().st_size==log_before
                assert pixels(body)==retained
            print('Dropped',filename,flush=True)
        key('p')
        paused = pixels(body)
        time.sleep(.4)
        assert pixels(body)==paused
        drag(960,410,1090,459)
        orbit = pixels(body)
        assert orbit!=paused
        for _ in range(3):
            button(4,True)
            button(4,False)
        assert pixels(body)!=orbit
        snapshot('Orbit')
        key('r')
        assert pixels(body)==paused
        old = pixels(caption)
        key('c')
        assert pixels(caption)!=old
        moving = pixels(body)
        time.sleep(.25)
        assert pixels(body)!=moving
        snapshot('Revolution')
        assert 'SCRIPT ERROR' not in log.read_text()
        print('Desktop drops, pause, orbit, zoom, reset and clip switch passed.')


if __name__=='__main__':
    check()
