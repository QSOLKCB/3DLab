"""Verify a dedicated 48 kHz stereo s16le monitor capture of Play stereo check."""
from array import array
from pathlib import Path
import sys

RATE = 48000


def verify(raw):
    assert len(raw)%4==0, 'Truncated stereo samples'
    samples = array('h',raw)
    if sys.byteorder!='little':
        samples.byteswap()
    channels = samples[::2],samples[1::2]
    starts = []
    for i,target in enumerate([510,760]):
        signal = channels[i]
        active = [k for k,s in enumerate(signal) if abs(s)>100]
        assert active, 'Silent channel'
        a,b = active[0],active[-1]
        starts.append(a)
        duration = (b-a)/RATE
        assert .38<duration<.41, duration
        peak = max(map(abs,signal))
        other = max(map(abs,channels[1-i][a:b+1]))
        assert 2000<peak<3000 and other<10, (peak,other)
        cycles = sum(signal[j-1]<=0<signal[j] for j in range(a+1,b+1))
        frequency = cycles/duration
        assert abs(frequency-target)<4, frequency
        print('LR'[i],round(frequency,1),'Hz,',round(duration,3),'s, peak',peak,'opposite peak',other)
    delay = (starts[1]-starts[0])/RATE
    assert abs(delay-.76)<.02, delay
    print('Left to right',round(delay,3),'s')


if __name__=='__main__':
    verify(Path(sys.argv[1]).read_bytes())
