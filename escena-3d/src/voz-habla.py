# Saca de cada muestra, a 40 muestras/s: energía, apertura (500-1400 Hz), silbido (>3,5 kHz) y redondez (grave dominante).
import subprocess,glob,os,json,base64,sys,numpy as np
R=sys.argv[1];out={}
for f in sorted(glob.glob(R+'/web/voces/*.m4a')):
    a=np.frombuffer(subprocess.run(['ffmpeg','-v','quiet','-i',f,'-f','f32le','-ac','1','-ar','16000','-'],capture_output=True,check=True).stdout,np.float32)
    n=int(np.ceil(len(a)/400));a=np.pad(a,(0,n*400+1024-len(a)));w=np.hanning(1024);fr=np.fft.rfftfreq(1024,1/16000)
    S=np.array([np.abs(np.fft.rfft(a[max(0,i*400-312):max(0,i*400-312)+1024]*w))**2 for i in range(n)])
    b=lambda lo,hi:S[:,(fr>=lo)&(fr<hi)].sum(1)
    tot=b(80,8000)+1e-9;e=np.sqrt(tot);e=np.clip(e/np.percentile(e,97),0,1);e[e<.04]=0
    m=b(500,1400)/tot;hi=b(3500,8000)/tot;lo=b(80,400)/tot
    ab=np.clip(e**.7*(.35+m*1.6)*(1-hi),0,1);si=np.clip(hi*1.8,0,1)*(e>.03);re=np.clip((lo-.45)*2.2,0,1)*(e>.08)
    out[os.path.basename(f)[:-4]]=base64.b64encode((np.stack([e,ab,si,re],1)*255).astype(np.uint8).tobytes()).decode()
open(R+'/web/habla.js','w').write('/* Generado de web/voces/*.m4a: energía, apertura, silbido y redondez a 40 por segundo. */\nwindow.HABLA='+json.dumps(out,separators=(',',':'))+';\n')
