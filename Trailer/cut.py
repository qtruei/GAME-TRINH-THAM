import cv2 as c,numpy as np,subprocess as sp,os
from PIL import Image,ImageDraw,ImageFont
from scipy.signal import sosfilt,butter
os.chdir(os.path.dirname(os.path.abspath(__file__)))
rng=np.random.default_rng(41)
R=48000
mix=np.zeros((26*R,2))
def add(path,start,length,level,offset=0):
 a=np.frombuffer(sp.check_output(['ffmpeg','-loglevel','error','-ss',str(offset),'-i','../wwwroot/audio/'+path+'.mp3','-t',str(length),'-ar','48000','-ac','2','-f','f32le','-']),np.float32).reshape(-1,2)
 t=np.arange(len(a))/R
 mix[int(start*R):int(start*R)+len(a)]+=a*level/np.mean(a*a)**.5*np.clip(np.minimum(t*6,(t[-1]-t)*3),0,1)[:,None]
add('music/menu-open-theme',0,26,.061,15)
mix[:13*R]*=.53
add('foley/village-v1',0,13,.021)
add('voices/narrator/narrator-intro-6',.2,13,.12)
for s in [0,4,8,13.3,16,17.6,19,20,20.7,21.2,22]:
 t=np.arange(R*3)/R
 n=sosfilt(butter(2,380,fs=R,output='sos'),rng.normal(size=len(t)))
 mix[int(s*R):int(s*R)+len(t)]+=((.28*np.sin(2*np.pi*(43*t-3*np.exp(-t*19)))+n)*np.exp(-t*2.6)*np.minimum(1,t*150))[:,None]
 if s:
  mix[int(s*R)-R:int(s*R)]+=(n[:R]*t[:R]**5)[:,None]
mix[-R:]*=np.linspace(1,0,R)[:,None]
from scipy.io.wavfile import write
write('sound.wav',R,(np.tanh(mix*1.65)*31000).astype('int16'))
cap=c.VideoCapture('LangVuDai1941_OfficialTrailer_1080p.mp4')
p=sp.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s','1920x1080','-r','30','-i','-','-i','sound.wav','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-c:a','aac','-b:a','256k','-movflags','+faststart','VuDai-Demo.mp4'],stdin=sp.PIPE)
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
cards=[(.35,3.8,card('THÁNG MƯỜI   1941','LÀNG VŨ ĐẠI')),(13.3,15.95,card('TÌM RA HUNG THỦ TRONG','72 GIỜ')),(22,26,card('ĐÊM CANH TƯ','VŨ ĐẠI KỲ ÁN','BẢN DEMO'))]
lut=np.uint8(np.clip((np.arange(256)/255)**.81*268-4,0,255))
out=np.zeros((1080,1920,3),np.uint8)
for start,end,src in [(0,4,25),(4,6.5,21),(6.5,8,3.2),(8,10.5,4.8),(10.5,13.3,8.2),(13.3,16,18.5),(16,17.6,13.3),(17.6,19,16),(19,20,7),(20,20.7,11.6),(20.7,21.2,10),(21.2,22,5.4),(22,26,25)]:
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
  gain=min(1,t*1.7,(26-t)*1.4,abs(t-13.3)*3,abs(t-22)*4)
  out[140:940]=c.convertScaleAbs(b,alpha=gain)
  p.stdin.write(out.tobytes())
p.stdin.close()
assert p.wait()==0
os.remove('sound.wav')
