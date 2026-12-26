import {MeshoptSimplifier as S} from 'meshoptimizer'; import fs from 'fs'; import zlib from 'zlib';
await S.ready; const D=process.argv[2]||'bruto',M=JSON.parse(fs.readFileSync(D+'/meta.json')),bufs=[],out=[]; let off=0;
for(const m of M){const b=fs.readFileSync(`${D}/${m.nome}.bin`),n=b.readUInt32LE(0),k=b.readUInt32LE(4);let o=8;const f=c=>{const a=new Float32Array(b.buffer.slice(b.byteOffset+o,b.byteOffset+o+c*4));o+=c*4;return a},P=f(n*3),N=f(n*3),U=f(n*2),W=f(n*4),B=new Uint8Array(b.subarray(o,o+=n*4)),ZC=new Uint8Array(b.subarray(o,o+n*2));o+=((n*2+3)>>2)*4;const I=new Uint32Array(b.buffer.slice(b.byteOffset+o,b.byteOffset+o+k*12));
 // atributos p/ erro: normal + uv ; rosto pesa mais (escala a posicao da cabeca)
 const yc=m.J.cabeca[1],A=new Float32Array(n*5),Q=new Float32Array(P);for(let i=0;i<n;i++){A.set([N[i*3],N[i*3+1],N[i*3+2],U[i*2],U[i*2+1]],i*5)}
 const simp=(idx,t,err)=>{const c=[];/* por camada+zona para manter fronteiras */return S.simplifyWithAttributes(idx,Q,3,A,5,[.12,.12,.12,.3,.3],null,t*3,err,[])[0]};
 // cabeca/maos: orcamento proprio
 const head=[],rest=[];for(let t=0;t<I.length;t+=3){const v=I[t],z=ZC[v*2];(P[v*3+1]>yc&&(z===0||z===6||z===7)?head:rest).push(I[t],I[t+1],I[t+2])}
 const grande=m.tris>20000,hq=grande?1e9:Math.min(3400,m.tris*.32),h0=head.length/3<=hq?Uint32Array.from(head):simp(Uint32Array.from(head),hq,.05),r0=simp(Uint32Array.from(rest),Math.max(1000,m.tris-h0.length/3),.05);
 const L0=Uint32Array.from([...h0,...r0]);let L1=S.simplifyWithAttributes(L0,Q,3,A,5,[.05,.05,.05,.1,.1],null,m.tris1*3,.2,[])[0];if(L1.length>m.tris1*4.5)L1=S.simplifySloppy(L0,Q,3,null,m.tris1*3,.2)[0];
 const mp=new Int32Array(n).fill(-1),ord=[];for(const i of L0)if(mp[i]<0){mp[i]=ord.length;ord.push(i)}const nv=ord.length;
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const i of ord)for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],P[i*3+a]);hi[a]=Math.max(hi[a],P[i*3+a])}const s=Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]);
 const p=new Uint16Array(nv*3),nn=new Int8Array(nv*3),u=new Uint16Array(nv*2),sk=new Uint8Array(nv*4),sw=new Uint8Array(nv*4),z=new Uint8Array(nv),c=new Uint8Array(nv);
 ord.forEach((i,j)=>{for(let a=0;a<3;a++){p[j*3+a]=Math.round((P[i*3+a]-lo[a])/s*65535);nn[j*3+a]=Math.round(N[i*3+a]*127)}for(let a=0;a<2;a++)u[j*2+a]=Math.round(Math.min(1,Math.max(0,U[i*2+a]))*65535);let r=255;for(let a=3;a>=0;a--){sk[j*4+a]=B[i*4+a];const w=a?Math.round(W[i*4+a]*255):r;sw[j*4+a]=w;r-=w}z[j]=ZC[i*2];c[j]=ZC[i*2+1]});
 if(nv>65535)throw m.nome;const i0=Uint16Array.from(L0,i=>mp[i]),i1=Uint16Array.from(L1,i=>mp[i]);
 // de-intercala p/ comprimir melhor
 const plan=(a,w)=>{const r=Buffer.from(a.buffer,a.byteOffset,a.byteLength);return r};
 const e={o:off,nv,n0:i0.length,n1:i1.length,lo,s};for(const a of [p,u,i0,i1,nn,sk,sw,z,c]){const q=Buffer.from(a.buffer,a.byteOffset,a.byteLength),pad=(4-q.length%4)%4;bufs.push(q,Buffer.alloc(pad));off+=q.length+pad}
 const R=x=>x.map(v=>+v.toFixed(4));out.push({nome:m.nome,hq:+m.hq.toFixed(4),alt:+m.alt.toFixed(3),cab:R(m.cab),J:m.ordem.map(k=>R(m.J[k])),R:m.ordem.map(k=>R(m.R[k])),...e});console.log(m.nome,'v',nv,'t0',i0.length/3|0,'cab',h0.length/3|0,'t1',i1.length/3|0)}
const z=zlib.gzipSync(Buffer.concat(bufs),{level:9}),pai=M[0].ordem.map(k=>M[0].pai[k]?M[0].ordem.indexOf(M[0].pai[k]):-1);
fs.mkdirSync('saida',{recursive:true});fs.writeFileSync('saida/gente.js','// Gerado por ferramentas/gente (dados CC0 do MakeHuman). Não editar.\nwindow.GENTE='+JSON.stringify({ossos:M[0].ordem,pai,mod:out})+';\nwindow.GENTE.bin="'+z.toString('base64')+'";\n');
const cam=['misc','pMj','pMm','pMv','pMn','pFj','pFm','pFv','pFn','m03','m04','m05','m06','m02','terno','linho','batina','macacao','f01','f02','fs','fe','saia','midi','renda','ftern','sap','cab1','cab2','cab3'];
fs.writeFileSync('saida/peles.js','// Texturas de pele, roupa e cabelo (dados CC0 do MakeHuman). Não editar.\nwindow.PELES=['+cam.map(c=>`"${fs.readFileSync('cam/'+c+'.webp').toString('base64')}"`).join(',\n')+'];\n');
console.log('gente',fs.statSync('saida/gente.js').size/1e6,'peles',fs.statSync('saida/peles.js').size/1e6);
