"""Makes the three small files the Saturn scene loads. Run: python -I saturn-pack.py rings.png map.jpg hyg.csv.gz outdir"""
import sys, site; sys.path.append(site.getusersitepackages())
import csv, gzip, io, math, struct
import numpy as np
from PIL import Image
rings, smap, hyg, out = sys.argv[1:5]
R = 60268.0
# ---- rings: one line through the picture, stretched so its edges sit at the true radii (km)
a = np.asarray(Image.open(rings).convert("RGBA")).astype(float)
al = a[a.shape[0]//4:3*a.shape[0]//4, :, 3].mean(0)/255
s = np.convolve(np.pad(al,4,mode="edge"), np.ones(9)/9, "valid")
def edge(lo, hi, lev, rise):
    k = s[lo:hi] > lev; i = np.argmax(k if rise else ~k); return lo+int(i)
ix = [edge(300,520,.02,True), edge(2450,2650,.72,True), edge(5300,5520,.65,False), edge(5700,6050,.70,True),
      7200+int(np.argmin(s[7200:7500])), edge(7560,7760,.45,False)]
km = [74658, 91975, 117580, 122170, 133589, 136775]
print("edges found at", ix)
N = 2048; r0, r1 = 1.22, 2.36
r = (r0+(np.arange(N)+.5)/N*(r1-r0)); k = r*R
src = np.interp(k, km, ix, left=0, right=len(al)-1)
# average over each output texel
fine = np.interp(np.linspace(r0,r1,N*8+1)[:-1]*R, km, ix)
A = np.interp(fine, np.arange(len(al)), al).reshape(N,8).mean(1)
raw = -np.log(1-np.clip(A,0,.985))
def region(lo,hi,soft=60): return 1/(1+np.exp(-(k-lo)/soft))*1/(1+np.exp((k-hi)/soft))
C,B,D,Ar = region(74658,91975),region(91975,117580),region(117580,122170),region(122170,136775,25)
tau = raw*(C*.21+B*.80+D*.28+Ar*.43)
# more spread inside the B ring, as the picture squeezes it
mB = (raw*B).sum()/B.sum(); tau += B*(raw-mB)*.9
# fine ringlets made a little clearer in the A and C rings: the picture has them, but flattened
wide = np.convolve(np.pad(tau,30,mode="edge"),np.ones(61)/61,"valid"); keep = region(75600,91300)*1.1+region(122900,136200)*1.6
tau += keep*(tau-wide)
tau = np.clip(tau,0,4)*(k>74500)*(k<136790)
for n,m in zip("CBDA",(C,B,D,Ar)): print(n,"mean depth",round(float((tau*m).sum()/m.sum()),3))
dust = 1.0*np.exp(-((k-140180)/60)**2)+.16*np.exp(-((k-140180)/260)**2)+.10*np.exp(-((k-133589)/50)**2)
im = np.zeros((4,N,3),np.uint8)
im[:,:,0] = np.round(np.sqrt(tau/4)*255); im[:,:,1] = np.round(np.clip(dust,0,1)*255)
Image.fromarray(im).save(out+"/rings.png",optimize=True)
# ---- cloud bands: the map averaged round the planet, 512 steps from south to north, a little local contrast added
m = np.asarray(Image.open(smap).convert("RGB")).astype(float).mean(1)[::-1].reshape(512,2,3).mean(1)
g = np.exp(-.5*(np.arange(-40,41)/16)**2); g/=g.sum()
low = np.stack([np.convolve(np.pad(m[:,c],40,mode="edge"),g,"valid") for c in range(3)],1)
b = np.clip(low+(m-low)*1.7,0,255)
Image.fromarray(np.repeat(b[None].round().astype(np.uint8),4,0)).save(out+"/bands.png",optimize=True)
# ---- the real stars behind, in the frame of the rings (y = Saturn's pole), for the time the Sun is 20 degrees south of them
rad = math.radians; eps = rad(23.4393)
def radec(ra,de): return np.array([math.cos(de)*math.cos(ra),math.cos(de)*math.sin(ra),math.sin(de)])
pole = radec(rad(40.589),rad(83.537))
def ecl(l,b=0): v=np.array([math.cos(b)*math.cos(l),math.cos(b)*math.sin(l),math.sin(b)]); return np.array([v[0],v[1]*math.cos(eps)-v[2]*math.sin(eps),v[1]*math.sin(eps)+v[2]*math.cos(eps)])
def sun(l): # Sun seen from Saturn, Saturn at heliocentric longitude l, orbit tilt 2.485, node 113.6
    i,n=rad(2.485),rad(113.6); return -ecl(l,math.asin(math.sin(i)*math.sin(l-n)))
best = min((abs(math.degrees(math.asin(sun(rad(d))@pole))+20),d) for d in np.arange(355,449,.05)); L = rad(best[1]); S = sun(L)
print("Saturn longitude",best[1]%360,"sun latitude",math.degrees(math.asin(S@pole)))
f = S-(S@pole)*pole; f/=np.linalg.norm(f); Z=-f; Y=pole; X=np.cross(Y,Z); M=np.array([X,Y,Z])
print("S",M@S)
for sg in(1,-1):
    e = np.cross(ecl(0,math.pi/2),S); e/=np.linalg.norm(e); v=S*math.cos(rad(6.1))+sg*e*math.sin(rad(6.1)); print("Earth",M@v)
rows=[]
for q in csv.DictReader(io.TextIOWrapper(gzip.open(hyg),"utf-8")):
    try: mag=float(q["mag"]); v=M@radec(float(q["ra"])*math.pi/12,rad(float(q["dec"])))
    except ValueError: continue
    if q["proper"]=="Sol" or mag>6.2 or v@(M@S)<math.cos(rad(112)): continue
    ci=float(q["ci"] or .6); rows.append((mag,v,ci))
rows.sort(key=lambda t:t[0]); print(len(rows),"stars, brightest",[round(t[0],2) for t in rows[:5]])
open(out+"/stars.bin","wb").write(b"".join(struct.pack("<hhhBB",*(int(round(c*32767)) for c in v),int(np.clip((mg+2)*28,0,255)),int(np.clip((ci+.5)*90,0,255))) for mg,v,ci in rows))
