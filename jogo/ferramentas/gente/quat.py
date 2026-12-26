import numpy as np
def nz(v): v=np.asarray(v,float); return v/np.linalg.norm(v)
def ver(a,b): # quaternion (x,y,z,w) minimo que leva a em b
    a,b=nz(a),nz(b); c=np.cross(a,b); q=np.array([*c,1+a@b]); return q/np.linalg.norm(q)
def mul(a,b): x,y,z,w=a; X,Y,Z,W=b; return np.array([w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z])
def inv(q): return np.array([-q[0],-q[1],-q[2],q[3]])
def rot(q,v): v=np.asarray(v,float); u=q[:3]; t=2*np.cross(u,v); return v+q[3]*t+np.cross(u,t)
