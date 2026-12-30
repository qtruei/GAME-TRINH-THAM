from pathlib import Path
s=Path('cut.py').read_text('utf-8-sig')
s=s[:s.index('mix=')]+"""T=40
time=np.arange(T*R)/R
def read(path):
 return np.frombuffer(sp.check_output(['ffmpeg','-loglevel','error','-i','../wwwroot/audio/'+path+'.mp3','-ar','48000','-ac','2','-f','f32le','-']),np.float32).reshape(-1,2)
music=read('music/menu-open-theme')[R*14:R*54]
music=music*.085/np.mean(music**2)**.5
fx=np.zeros_like(music)
voice=np.zeros_like(music)
duck=np.ones(len(time))
last=0
for start,who,line in [(.5,'chi-pheo','wake'),(8,'npc-ba-kien','greet'),(20,'npc-truong-tuan','pursuit'),(30,'chi-pheo','confront')]:
 a=read('voices/'+who+'/'+who+'-'+line)
 end=start+len(a)/R
 print(who,start,end,flush=True)
 assert start-last>=.49
 last=end
 voice[int(start*R):int(start*R)+len(a)]=a*.125/np.mean(a*a)**.5
 duck=np.minimum(duck,np.clip(np.maximum(start-time,time-end)*2.8,0,1))
for s in [0,7.2,18.7,19.35,23.6,24.8,25.8,26.6,27.3,27.9,28.4,28.8,29.1,35,36.5]:
 t=np.arange(2*R)/R
 n=sosfilt(butter(2,520,fs=R,output='sos'),rng.normal(size=len(t)))
 hit=(.36*np.sin(2*np.pi*(48*t-4*np.exp(-t*22)))+n)*np.exp(-t*3.7)*np.minimum(1,t*220)
 i=round(s*R)
 fx[i:i+len(t)]+=hit[:,None]
 if s in [7.2,18.7,23.6,29.1,35]:
  fx[i-R:i]+=(n[:R]*t[:R]**4*1.5)[:,None]
silence=np.clip(np.maximum(29.55-time,time-34.6)*4,0,1)
bed=(music*(.105+.895*duck[:,None])+fx*duck[:,None])*silence[:,None]
bed*=np.clip(np.minimum(time*5,(T-time)*.7),0,1)[:,None]
mix=voice+bed
mix=.85*np.tanh(mix*1.65)
from scipy.io.wavfile import write
write('mix40.wav',R,(mix*32767).astype('int16'))
"""+s[s.index('cap=c.'):]
s=s.replace('sound.wav','mix40.wav').replace('VuDai-Demo.mp4','VuDai-TruyDuoi.mp4')
s=s[:s.index('cards=')]+"""cards=[(.35,3.7,card('THÁNG MƯỜI   1941','LÀNG VŨ ĐẠI')),(18.6,20.5,card('TÌM RA HUNG THỦ TRONG','72 GIỜ')),(35,40,card('ĐÊM CANH TƯ','VŨ ĐẠI KỲ ÁN','BẢN DEMO'))]
"""+s[s.index('lut='):]
s=s[:s.index('for start,end,src')]+"""cuts=[(0,25),(4,21),(7.2,3.1),(9,8.9),(11,11),(13,15.3),(16,18.5),(18.6,26),(20.5,4.3),(22.2,6),(23.6,13.4),(24.8,16.8),(25.8,7.5),(26.6,23),(27.3,9.4),(27.9,14.3),(28.4,5.3),(28.8,10),(29.1,3.5),(30,24.5),(35,25),(40,0)]
for (start,src),(end,_) in zip(cuts,cuts[1:]):
"""+s[s.index(' cap.set'):]
s=s.replace('gain=min(1,t*1.7,(26-t)*1.4,abs(t-13.3)*3,abs(t-22)*4)','''gain=min(1,t*2,(40-t)*1.25,abs(t-7.1)*5,abs(t-18.5)*4,abs(t-35)*4)
  if 29.1<=t<35: gain*=np.clip(max(29.5-t,t-30)*2.2,0,1)
  if 23.6<=t<29.5: b=c.convertScaleAbs(b,alpha=1.14,beta=max(0,26-13*k))''')
Path('chase.py').write_text(s,'utf8')
