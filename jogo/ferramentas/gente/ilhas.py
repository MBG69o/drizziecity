from mh import *
from PIL import Image,ImageDraw
import sys
def ilhas(q,uq,nuv):
    p=np.arange(nuv)
    def f(x):
        while p[x]!=x: p[x]=p[p[x]]; x=p[x]
        return x
    for a in uq:
        r=f(a[0])
        for b in a[1:]: 
            k=f(b)
            if k!=r: p[k]=r
    return np.array([f(a[0]) for a in uq])
if __name__=='__main__':
    ims=[]
    for sx,L_ in (('male',['male_casualsuit02','male_casualsuit03','male_casualsuit04','male_casualsuit05','male_casualsuit06','male_worksuit01','male_elegantsuit01','toigo_male_double-breasted_suit','mindfront_kimono']),('female',['female_casualsuit01','female_casualsuit02','female_sportsuit01','female_elegantsuit01','toigo_dress_with_tiered_skirt','toigo_halter_dress_midi','toigo_female_suit','toigo_bodice_dress_with_lace_ruffle_skirt','aethelraed_flapper_dress'])):
        V=corpo(sx)
        for n in L_:
            P,q,uq,uv,W,d,m=veste(V,'outfit_'+n); il=ilhas(q,uq,len(uv)); T=[x for x in os.listdir(A+'textures') if x in('outfit_%s_dye.jpg'%n,'outfit_%s_dye.png'%n)][0]
            im=Image.open(A+'textures/'+T).convert('RGB').resize((460,460)); D=ImageDraw.Draw(im); print(n,len(P),len(q),'uv',uv.min(0).round(2),uv.max(0).round(2))
            for k,i in enumerate(sorted(set(il),key=lambda i:-(il==i).sum())[:40]):
                s=il==i; c=P[q[s]].reshape(-1,3); u=uv[uq[s]].reshape(-1,2); uc=u.mean(0)
                print('  ',k,s.sum(),'y',c[:,1].min().round(1),c[:,1].max().round(1),'x',c[:,0].min().round(1),c[:,0].max().round(1),'z',c[:,2].mean().round(1),'uv',uc.round(2)) if s.sum()>25 else 0
                D.text((uc[0]%1*460,(1-uc[1]%1)*460),str(k),fill='red')
            D.text((5,5),n,fill='blue'); ims.append(im)
    o=Image.new('RGB',(460*5,460*4)); [o.paste(x,(i%5*460,i//5*460)) for i,x in enumerate(ims)]; o.save('ilhas.png')
