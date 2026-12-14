"""Original synthesized glass bells and two-note steam whistle."""
import math, wave, struct
for sound, notes in [('visit',[784,988,1175,1568]),('train',[392,523,659])]:
    with wave.open('public/hallowseve26/audio/'+sound+'.wav','wb') as out:
        out.setparams((1,2,22050,0,'NONE',''))
        for i in range(33075):
            s=0
            for n,hz in enumerate(notes):
                t=i/22050-n*.106
                if t<0:continue
                phase=math.tau*hz*t
                if sound=='train':s+=min(1,t*7)*math.exp(-2*t)*math.sin(phase+.5*math.sin(26*t))
                else:s+=min(1,t*250)*math.exp(-7*t)*(math.sin(phase)+.27*math.sin(phase*2.84))
            out.writeframesraw(struct.pack('<h',int(4900*s)))
# Layered winter foley, no samples. Envelopes return to zero at both ends.
import random
random.seed(261225)
for name in ['hearth','skates','merry','carol','sunset']:
    with wave.open('public/hallowseve26/audio/'+name+'.wav','wb') as out:
        out.setparams((1,2,22050,0,'NONE',''))
        filtered=0
        for i in range(44100):
            t=i/22050
            noise=random.uniform(-1,1)
            filtered=.91*filtered+.09*noise
            if name=='hearth':
                s=filtered*.7+noise*.38*math.exp(-200*(t%.233))
            elif name=='skates':
                s=(noise-filtered)*math.sin(5*t)**8*.21+math.sin(6300*t+500*t*t)*.04
            elif name=='merry':
                s=sum(math.sin(6.283*(h*t+4*math.sin(t*9+j)))*max(0,math.sin(t*(17+j)+j))**3 for j,h in enumerate([430,572,702]))*.14
            elif name=='carol':
                s=sum(math.sin(math.tau*t*h+.18*math.sin(t*24)) for h in [392,493.88,587.33,784])*.09
            else:
                s=sum(math.sin(math.tau*t*h)*math.exp(-2.4*(t%.667)) for h in [523,659,1046,1571])*.16
            out.writeframesraw(struct.pack('<h',int(14800*s*min(t*15,1,(2-t)*4))))
