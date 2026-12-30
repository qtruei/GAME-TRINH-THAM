import cv2 as c,numpy as np,subprocess as sp,os
from PIL import Image,ImageDraw,ImageFont
from scipy.signal import sosfilt,butter
os.chdir(os.path.dirname(os.path.abspath(__file__)))
rng=np.random.default_rng(41)
R=48000
T=40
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
cap=c.VideoCapture('LangVuDai1941_OfficialTrailer_1080p.mp4')
p=sp.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s','1920x1080','-r','30','-i','-','-i','mix40.wav','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-c:a','aac','-b:a','256k','-movflags','+faststart','VuDai-TruyDuoi.mp4'],stdin=sp.PIPE)
def card(top,title,bottom=''):
 im=Image.new('L',(1800,420))
 d=ImageDraw.Draw(im)
 for txt,y,size,gap,font in [(top,52,34,10,'arial'),(title,204,128,9,'palab'),(bottom,363,42,12,'pala')]:
  f=ImageFont.truetype('C:/Windows/Fonts/'+font+'.ttf',size)
  x=900-sum(f.getlength(l)+gap for l in txt)/2
  for l in txt:
   d.text((x,y),l,font=f,anchor='lm',fill=255)
   x+=f.getlength(l)+gap
 for sign in [-1,1]:
  d.line((900+sign*18,301,900+sign*235,301),168,2)
 d.polygon([(900,293),(908,301),(900,309),(892,301)],255)
 return np.array(im,dtype='float32')[:,:,None]/255
cards=[(.35,3.7,card('THÁNG MƯỜI   1941','LÀNG VŨ ĐẠI')),(18.6,20.5,card('TÌM RA HUNG THỦ TRONG','72 GIỜ')),(35,40,card('ĐÊM CANH TƯ','VŨ ĐẠI KỲ ÁN','BẢN DEMO'))]
lut=np.uint8(np.clip((np.arange(256)/255)**.81*268-4,0,255))
out=np.zeros((1080,1920,3),np.uint8)
cuts=[(0,25),(4,21),(7.2,3.1),(9,8.9),(11,11),(13,15.3),(16,18.5),(18.6,26),(20.5,4.3),(22.2,6),(23.6,13.4),(24.8,16.8),(25.8,7.5),(26.6,23),(27.3,9.4),(27.9,14.3),(28.4,5.3),(28.8,10),(29.1,3.5),(30,24.5),(35,25),(40,0)]
for (start,src),(end,_) in zip(cuts,cuts[1:]):
 cap.set(1,round(src*30))
 for k in range(round((end-start)*30)):
  t=start+k/30
  ok,a=cap.read()
  assert ok
  b=c.LUT(a[89:889],lut)
  for l,r,m in cards:
   if l<=t<r:
    u=min(1,(t-l)*2.8,(r-t)*2.8)
    b=c.convertScaleAbs(b,alpha=1-.67*u)
    roi=b[190:610,60:1860]
    roi[:]=roi+(np.array([165,220,252],np.float32)-roi)*(m*u)
  gain=min(1,t*2,(40-t)*1.25,abs(t-7.1)*5,abs(t-18.5)*4,abs(t-35)*4)
  if 29.1<=t<35: gain*=np.clip(max(29.5-t,t-30)*2.2,0,1)
  if 23.6<=t<29.5: b=c.convertScaleAbs(b,alpha=1.14,beta=max(0,26-13*k))
  out[140:940]=c.convertScaleAbs(b,alpha=gain)
  p.stdin.write(out.tobytes())
p.stdin.close()
assert p.wait()==0
os.remove('mix40.wav')
