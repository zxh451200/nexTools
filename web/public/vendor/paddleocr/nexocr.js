(()=>{var No=Object.defineProperty;var A0=(e,t,r)=>t in e?No(e,t,{enumerable:!0,configurable:!0,writable:!0,value:r}):e[t]=r;var jt=(e=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(e,{get:(t,r)=>(typeof require<"u"?require:t)[r]}):e)(function(e){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+e+'" is not supported')});var Do=(e,t)=>()=>(e&&(t=e(e=0)),t);var O0=(e,t)=>()=>(t||e((t={exports:{}}).exports,t),t.exports),B0=(e,t)=>{for(var r in t)No(e,r,{get:t[r],enumerable:!0})};var Po=(e,t,r)=>A0(e,typeof t!="symbol"?t+"":t,r);function xr(e,t){return Vo(e,t)}function N0(e){Vo=e}function qo(e){return e>0?Math.floor(e):Math.ceil(e)}function hr(e,t,r){return Math.max(t,Math.min(e,r))}function Xi(e,t,r,i,n="high"){return D0(e,t,r,i,n).getImageData(0,0,t,r)}function D0(e,t,r,i,n="high"){let s=Zt(e),a=xr(t,r).getContext("2d");return a.imageSmoothingEnabled=n!==!1,n&&(a.imageSmoothingQuality=n),i==="fill"?a.scale(Math.min(t/e.width,1),Math.min(r/e.height,1)):a.scale(t/e.width,r/e.height),a.drawImage(s,0,0),a}function Zt(e,t,r){let i=xr(t||e.width,r||e.height);return i.getContext("2d").putImageData(e,0,0),i}function Qi(e,t,r){let i=e.data,n=[],s=[],a=[],u=0,l=0;for(let d=0;d<i.length;d+=4)a[l]||(a[l]=[]),s[l]||(s[l]=[]),n[l]||(n[l]=[]),n[l][u]=(i[d]/255-t[0])/r[0],s[l][u]=(i[d+1]/255-t[1])/r[1],a[l][u]=(i[d+2]/255-t[2])/r[2],u++,u===e.width&&(u=0,l++);return[a,s,n]}async function P0(e,t,r,i,n,s){let{transposedData:a,image:u}=U0(e,n,s),l=(await q0(a,u,t,r))[0].data,d=l.reduce((c,f)=>Math.max(c,f)),h=l.findIndex(c=>c===d);return i[h]}function U0(e,t,r){let i=Xi(e,t,r);return{transposedData:Qi(i,[.485,.456,.406],[.229,.224,.225]),image:i}}async function q0(e,t,r,i){let n=e.flat(Number.POSITIVE_INFINITY),s=Float32Array.from(n),a=new r.Tensor("float32",s,[1,3,t.height,t.width]),u={};u[i.inputNames[0]]=a;let l=await i.run(u);return Object.values(l)}function L0(e){if(e.length===0)throw new Error("Empty contour");let t=W0([...e]),r=Number.POSITIVE_INFINITY,i={center:{x:0,y:0},size:{width:0,height:0},angle:0};for(let n=0;n<t.length;n++){let s=t[n],a=t[(n+1)%t.length],u={x:a.x-s.x,y:a.y-s.y},l=Math.hypot(u.x,u.y),[d,h]=[u.x/l,u.y/l],c=Number.POSITIVE_INFINITY,f=Number.NEGATIVE_INFINITY,b=Number.POSITIVE_INFINITY,y=Number.NEGATIVE_INFINITY;for(let k of t){let $=(k.x-s.x)*d+(k.y-s.y)*h;c=Math.min(c,$),f=Math.max(f,$);let w=-(k.x-s.x)*h+(k.y-s.y)*d;b=Math.min(b,w),y=Math.max(y,w)}let _=(f-c)*(y-b);if(_<r){r=_;let k=(c+f)/2,$=(b+y)/2;i.center={x:s.x+d*k-h*$,y:s.y+h*k+d*$},i.size={width:f-c,height:y-b},i.angle=Math.atan2(h,d)*(180/Math.PI)}}return i.size.width<i.size.height&&([i.size.width,i.size.height]=[i.size.height,i.size.width],i.angle+=90),i.angle=(i.angle%180+180)%180,i}function W0(e){e.sort((i,n)=>i.x-n.x||i.y-n.y);let t=[];for(let i of e){for(;t.length>=2&&Lo(t[t.length-2],t[t.length-1],i)<=0;)t.pop();t.push(i)}let r=[];for(let i=e.length-1;i>=0;i--){let n=e[i];for(;r.length>=2&&Lo(r[r.length-2],r[r.length-1],n)<=0;)r.pop();r.push(n)}return t.slice(0,-1).concat(r.slice(0,-1))}function Lo(e,t,r){return(t.x-e.x)*(r.y-e.y)-(t.y-e.y)*(r.x-e.x)}function V0(e,t,r="CHAIN_APPROX_SIMPLE"){let i=e.length,n=i>0?e[0].length:0,s=Array.from({length:i},()=>new Array(n).fill(!1));for(let a=0;a<i;a++)for(let u=0;u<n;u++)if(e[a][u]!==0&&!s[a][u]&&Go(e,u,a)){let l=G0(e,s,u,a,r==="CHAIN_APPROX_SIMPLE");t.push(l)}}function Go(e,t,r){return e[r][t]!==0&&(r>0&&e[r-1][t]===0||r<e.length-1&&e[r+1][t]===0||t>0&&e[r][t-1]===0||t<e[0].length-1&&e[r][t+1]===0)}function G0(e,t,r,i,n){let s=[],a={x:r,y:i},u={x:r-1,y:i},l=new Map,d=new Map;function h(_){return _.x+_.y*e[0].length}function c(_){let k=Math.floor(_/e[0].length);return{x:_%e[0].length,y:k}}function f(_,k){let $=h(_),w=h(k),I=Zi(k.x-_.x,k.y-_.y),S=Zi(_.x-k.x,_.y-k.y),T=l.get($)??[],C=l.get(w)??[];l.set($,[...T,I]),l.set(w,[...C,S])}function b(_){let k=h(a);u=a,a={x:a.x+ii[_].dx,y:a.y+ii[_].dy},f(u,a);let $=(d.get(k)??[]).filter(w=>w!==_);$.length>0?d.set(k,$):d.delete(k)}l.set(h(a),[Zi(-1,0)]);let y=0;do{s.push(a),t[a.y][a.x]=!0;let _=H0(e,l,a);if(_.length===0){if(d.size===0)break;let[k,$]=Array.from(d.entries()).at(0),w=$[0];a=c(k),b(w)}if(_.length>=1){let k=h(a);d.set(k,_);let $=_[0];b($)}y++}while(y<1e9);return n?F0(s):s}function H0(e,t,r){function i(a){return a.x+a.y*e[0].length}let n=t.get(i(r))??[],s=[];for(let[a,{dx:u,dy:l}]of ii.entries()){if(n.includes(a))continue;let d=r.x+u,h=r.y+l;d>=0&&d<e[0].length&&h>=0&&h<e.length&&Go(e,d,h)&&s.push(a)}return s}function Zi(e,t){let r=ii.findIndex(({dx:i,dy:n})=>e===i&&t===n);return r===-1?0:r}function F0(e){if(e.length<3)return[...e];let t=[e[0]];for(let r=1;r<e.length-1;r++){let i=t[t.length-1],n=e[r],s=e[r+1];j0(i,n,s)||t.push(n)}return t.push(e[e.length-1]),t}function j0(e,t,r){return(t.x-e.x)*(r.y-t.y)===(t.y-e.y)*(r.x-t.x)}function vr(e,t){var r;let i=document.createElement("canvas");i.width=e.width,i.height=e.height,i.getContext("2d").drawImage(e,0,0),t&&(i.id=t);try{(r=document?.body)==null||r.append(i)}catch{}}function Je(...e){Ji&&console.log(...e)}function Z0(...e){Ji&&console.log(e.map(t=>`%c${t}`).join(""),...e.map(t=>`color: ${t}`))}async function Ho(e){Y0(e);let t={det:"det"in e?e.det:{input:e.detPath,ratio:e.detRatio,on:async i=>{e.onDet&&e.onDet(i),e.onProgress&&e.onProgress("det",1,1)}},rec:"rec"in e?e.rec:{input:e.recPath,decodeDic:e.dic,imgh:e.imgh,on:async(i,n,s)=>{e.onRec&&e.onRec(i,{text:n.map(a=>a[0].t).join(""),mean:n.map(a=>a[0].mean).reduce((a,u)=>a+u,0)/n.length}),e.onProgress&&e.onProgress("rec",s,i+1)}},docCls:"rec"in e?e.docCls:e.docClsPath?{input:e.docClsPath}:void 0,analyzeLayout:"rec"in e?e.analyzeLayout:{columnsTip:e.columnsTip,docDirs:e.docDirs},...e},r=await Q0(t);return K0=r,r}function Y0(e){$t=!!e.dev,Ji=$t||!!e.log,$t||(Kt.l=()=>{},Rt.l=()=>{}),e.canvas&&N0(e.canvas),e.imageData&&(ni=e.imageData)}async function X0(e){let t;if(typeof window>"u"){let r=e;if(!r.data||!r.width||!r.height)throw new Error("invalid image data");return r}if(typeof e=="string"?(t=new Image,t.src=e,await new Promise(r=>{t.onload=r})):(e instanceof ImageData,t=e),t instanceof HTMLImageElement){let r=xr(t.naturalWidth,t.naturalHeight).getContext("2d");if(!r)throw new Error("canvas context is null");r.drawImage(t,0,0),t=r.getImageData(0,0,t.naturalWidth,t.naturalHeight)}if(t instanceof HTMLCanvasElement){let r=t.getContext("2d");if(!r)throw new Error("canvas context is null");t=r.getImageData(0,0,t.width,t.height)}return t}function en(){try{xr(1,1),ni(new Uint8ClampedArray(4),1,1)}catch(e){throw console.log("nodejs need set canvas, please use setOCREnv to set canvas and imageData"),e}}async function Q0(e){en();let t={ort:e.ort,ortOption:e.ortOption},r=e.docCls?await J0({...e.docCls,...t}):void 0,i=await ey({...e.det,...t}),n=await ty({...e.rec,...t});return{ocr:async s=>{let a=await X0(s),u=0;r&&(u=await r.docCls(a),Je("dir",u),a=jo(a,360-u));let l=await i.det(a),d=await n.rec(l),h=by(d,e.analyzeLayout);return Je(d,h),Kt.l("end"),{src:d,...h,docDir:u}},det:i.det,rec:n.rec,recRaw:n.rawRec}}function tn(e,t,r){return typeof t=="string"||t instanceof ArrayBuffer||t instanceof SharedArrayBuffer,e.InferenceSession.create(t,r)}async function J0(e){let t=await tn(e.ort,e.input,e.ortOption);return{docCls:async r=>P0(r,e.ort,t,[0,90,180,270],224,224)}}async function ey(e){en();let t=1,r=await tn(e.ort,e.input,e.ortOption);e.ratio!==void 0&&(t=e.ratio);async function i(n){var s;let a=n;if($t){let y=Zt(a);vr(y)}Kt.l("pre_det");let{data:u,width:l,height:d}=ny(a,t),{transposedData:h,image:c}=u;Kt.l("det");let f=await ry(h,c,r,e.ort);Kt.l("aft_det");let b=ay({data:f.data,width:f.dims[3],height:f.dims[2]},l,d,a);return(s=e?.on)==null||s.call(e,b),b}return{det:i}}async function ty(e){var t;en();let r=48,i=await tn(e.ort,e.input,e.ortOption),n=e.decodeDic.split(/\r\n|\r|\n/)||[];n.at(-1)===""?n[n.length-1]=" ":n.push(" "),e.imgh&&(r=e.imgh);let s=((t=e.optimize)==null?void 0:t.space)===void 0?!0:e.optimize.space;async function a(l,d){var h,c,f;let b=[];Kt.l("bf_rec");let y=gy(l,r),_=d?.topK||((h=e.multiChar)==null?void 0:h.topK)||2,k=d?.threshold||((c=e.multiChar)==null?void 0:c.threshold)||1e-5;for(let[$,w]of y.entries()){let{b:I,imgH:S,imgW:T}=w,C=await iy(I,S,T,i,e.ort),A=yy(C,n,{topK:_,threshold:k})[0];b.push({text:A,box:l[$].box,style:l[$].style}),(f=e?.on)==null||f.call(e,$,A,l.length)}return Kt.l("rec_end"),b}async function u(l){let d=[],h=await a(l,{topK:2,threshold:1e-5});for(let c of h){let f=c.text.map(_=>s&&_[0].t===""&&_[1].t===" "&&_[1].mean>.001?_[1]:_[0]),b=f.map(_=>_.t).join("").trim(),y=f.map(_=>_.mean).reduce((_,k)=>_+k,0)/f.length;y<.5||d.push({text:b,mean:y,box:c.box,style:c.style})}return d}return{rec:u,rawRec:a}}async function ry(e,t,r,i){let n=Float32Array.from(e.flat(3)),s=new i.Tensor("float32",n,[1,3,t.height,t.width]),a={};return a[r.inputNames[0]]=s,(await r.run(a))[r.outputNames[0]]}async function iy(e,t,r,i,n){let s=Float32Array.from(e.flat(3)),a=new n.Tensor("float32",s,[1,3,t,r]),u={};return u[i.inputNames[0]]=a,(await i.run(u))[i.outputNames[0]]}function ny(e,t){let r=Math.max(Math.round(e.height*t/32)*32,32),i=Math.max(Math.round(e.width*t/32)*32,32);if($t){let a=Zt(e);vr(a)}let n=Xi(e,i,r,"fill"),s=Qi(n,[.485,.456,.406],[.229,.224,.225]);if(Je(n),$t){let a=Zt(n);vr(a)}return{data:{transposedData:s,image:n},width:i,height:r}}function ay(e,t,r,i){Rt.l("");let n=Math.min(i.width,t),s=Math.min(i.height,r),{data:a,width:u,height:l}=e,d=new Uint8Array(u*l);for(let b=0;b<a.length;b++){let y=a[b]>.3?255:0;d[b]=y}if($t){let b=new Uint8ClampedArray(u*l*4);for(let k=0;k<a.length;k++){let $=k*4,w=a[k]>.3?255:0;b[$]=b[$+1]=b[$+2]=w,b[$+3]=255,d[k]=w}let y=ni(b,u,l),_=Zt(y);vr(_,"det_ru")}Rt.l("edge");let h=[],c=[];for(let b=0;b<l;b++)c.push(Array.from(d.slice(b*u,b*u+u)));let f=[];if(V0(c,f),$t){let b=document.querySelector("#det_ru").getContext("2d");for(let y of f){b.moveTo(y[0].x,y[0].y);for(let _ of y)b.lineTo(_.x,_.y);b.strokeStyle="red",b.closePath(),b.stroke()}}for(let b=0;b<f.length;b++){Rt.l("get_box");let y=3,_=f[b],{points:k,sside:$}=dy(_);if($<y)continue;let w=uy(k),I=w.points;if(w.sside<y+2)continue;let S=i.width/n,T=i.height/s;for(let j=0;j<I.length;j++)I[j][0]*=S,I[j][1]*=T;Rt.l("order");let C=py(I);for(let j of C)j[0]=hr(Math.round(j[0]),0,i.width),j[1]=hr(Math.round(j[1]),0,i.height);let A=qo(Wo(C[0],C[1])),x=qo(Wo(C[0],C[3]));if(A<=3||x<=3)continue;_y(I,"","red","det_ru"),Rt.l("crop");let P=cy(i,I);Rt.l("match best");let{bg:V,text:K}=hy(P),H=my(I,P,K);h.push({box:H,img:P,style:{bg:V,text:K}})}return Rt.l("e"),Je(h),h}function sy(e){let t=-1,r=e.length,i,n=e[r-1],s=0;for(;++t<r;)i=n,n=e[t],s+=i[1]*n[0]-i[0]*n[1];return s/2}function oy(e){let t=-1,r=e.length,i=e[r-1],n,s,a=i[0],u=i[1],l=0;for(;++t<r;)n=a,s=u,i=e[t],a=i[0],u=i[1],n-=a,s-=u,l+=Math.hypot(n,s);return l}function uy(e){let t=Math.abs(sy(e)),r=oy(e),i=t*1.5/r,n=[];for(let[l,d]of e.entries()){let h=e.at((l-1)%4),c=e.at((l+1)%4),f=d[0]-h[0],b=d[1]-h[1],y=Math.sqrt(f**2+b**2),_=f/y*i,k=b/y*i,$=d[0]-c[0],w=d[1]-c[1],I=Math.sqrt($**2+w**2),S=$/I*i,T=w/I*i;n.push([d[0]+_+S,d[1]+k+T])}let s=[n[0][0]-n[1][0],n[0][1]-n[1][1]],a=[n[2][0]-n[1][0],n[2][1]-n[1][1]],u=s[0]*a[1]-s[1]*a[0];return{points:n,sside:Math.abs(u)}}function ly(e,t,r){let i=t.width,n=t.height,s=r*Math.PI/180,a=Math.cos(s),u=Math.sin(s),l=e.x,d=e.y,h=i*.5,c=n*.5,f=[],b=l-h*a+c*u,y=d-h*u-c*a;f.push([b,y]);let _=l+h*a+c*u,k=d+h*u-c*a;f.push([_,k]);let $=l+h*a-c*u,w=d+h*u+c*a;f.push([$,w]);let I=l-h*a-c*u,S=d-h*u+c*a;return f.push([I,S]),f}function dy(e){let t=L0(e),r=Array.from(ly(t.center,t.size,t.angle)).sort((d,h)=>d[0]-h[0]),i=0,n=1,s=2,a=3;r[1][1]>r[0][1]?(i=0,a=1):(i=1,a=0),r[3][1]>r[2][1]?(n=2,s=3):(n=3,s=2);let u=[r[i],r[n],r[s],r[a]],l=Math.min(t.size.height,t.size.width);return{points:u,sside:l}}function Wo(e,t){return Math.sqrt((e[0]-t[0])**2+(e[1]-t[1])**2)}function py(e){let t=[[0,0],[0,0],[0,0],[0,0]],r=e.map(s=>s[0]+s[1]);t[0]=e[r.indexOf(Math.min(...r))],t[2]=e[r.indexOf(Math.max(...r))];let i=e.filter(s=>s!==t[0]&&s!==t[2]),n=i[1].map((s,a)=>s-i[0][a]);return t[1]=i[n.indexOf(Math.min(...n))],t[3]=i[n.indexOf(Math.max(...n))],t}function cy(e,t){let[r,i,n,s]=t.map(C=>({x:C[0],y:C[1]})),a=Math.sqrt((i.x-r.x)**2+(i.y-r.y)**2),u=Math.sqrt((s.x-r.x)**2+(s.y-r.y)**2),l=i.x-r.x,d=i.y-r.y,h=s.x-r.x,c=s.y-r.y,f=l*c-h*d;if(f===0)throw new Error("\u70B9\u5171\u7EBF\uFF0C\u65E0\u6CD5\u5F62\u6210\u77E9\u5F62");let b=a*c/f,y=-h*a/f,_=-u*d/f,k=l*u/f,$=-b*r.x-y*r.y,w=-_*r.x-k*r.y,I=Zt(e),S=xr(Math.ceil(a),Math.ceil(u)),T=S.getContext("2d");return T.setTransform(b,_,y,k,$,w),T.drawImage(I,0,0),T.resetTransform(),T.getImageData(0,0,S.width,S.height)}function hy(e){var t,r;let i=new Map,n=e.data;for(let h=0;h<n.length;h+=4){if(h/4%e.width>e.height*4)continue;let c=n[h],f=n[h+1],b=n[h+2],y=[c,f,b].join(",");i.set(y,(i.get(y)||0)+1)}let s=fy(i,20).map(h=>({el:h.el.split(",").map(Number),count:h.count})),a=((t=s.at(0))==null?void 0:t.el)||[255,255,255],u=((r=s.at(1))==null?void 0:r.el)||[0,0,0],l=u,d=100;if(ei(u,a)<d){let h=s.slice(1).filter(c=>ei(c.el,a)>50);h.length>0&&(l=[0,1,2].map(c=>Math.round(Fo(h.map(f=>[f.el[c],f.count]))))),(h.length===0||ei(l,a)<d)&&(l=a.map(c=>255-c)),Z0(`rgb(${l.join(",")})`)}return{bg:a,text:l,textEdge:u}}function ei(e,t){let r=e,i=t;return Math.sqrt((r[0]-i[0])**2+(r[1]-i[1])**2+(r[2]-i[2])**2)}function fy(e,t=1){let r=[];return e.forEach((i,n)=>{r.length===0?r.push({el:n,count:i}):(r.length<t?r.push({el:n,count:i}):r.find(s=>s.count<=i)&&r.push({el:n,count:i}),r.sort((s,a)=>a.count-s.count),r.length>t&&(r=r.slice(0,t)))}),r}function my(e,t,r){let i=0,n=t.height,s=0,a=t.width;function u(f){return ei(f,r)<200}e:for(let f=i;f<t.height;f++)for(let b=0;b<t.width;b++){let y=Jr(t,b,f);if(u(y)){i=f;break e}}e:for(let f=n-1;f>=0;f--)for(let b=0;b<t.width;b++){let y=Jr(t,b,f);if(u(y)){n=f;break e}}e:for(let f=s;f<t.width;f++)for(let b=i;b<=n;b++){let y=Jr(t,f,b);if(u(y)){s=f;break e}}e:for(let f=a-1;f>=0;f--)for(let b=i;b<=n;b++){let y=Jr(t,f,b);if(u(y)){a=f;break e}}let l=hr(i-1,0,4),d=hr(t.height-n-1,0,4),h=hr(s-1,0,4),c=hr(t.width-a-1,0,4);return[[e[0][0]+h,e[0][1]+l],[e[1][0]-c,e[1][1]+l],[e[2][0]-c,e[2][1]-d],[e[3][0]+h,e[3][1]-d]]}function Jr(e,t,r){let i=(r*e.width+t)*4;return Array.from(e.data.slice(i,i+4))}function gy(e,t){let r=[];function i(n){let s=Math.floor(t*(n.width/n.height)),a=Xi(n,s,t,void 0,!1);return $t&&vr(Zt(a,s,t)),{data:a,w:s,h:t}}for(let n of e){let s=n.img;s.width<s.height&&(s=jo(s,-90));let a=i(s);r.push({b:Qi(a.data,[.5,.5,.5],[.5,.5,.5]),imgH:a.h,imgW:a.w})}return Je(r),r}function yy(e,t,r){let i=e.dims[2],n=[],s=e.dims[0]-1,a=r.topK,u=r.threshold;function l(h){return t.at(h-1)??""}for(let h=0;h<e.data.length;h+=i*e.dims[1]){let c=[];for(let f=h;f<h+i*e.dims[1];f+=i){let b=e.data.slice(f,f+i),y=[];for(let _=0;_<b.length;_++){let k=b[_];if(!(k<u)){if(!(y.length===a&&k<=y.at(-1).v)){let $=y.findIndex(w=>w.v>k);$===-1?y.unshift({t:_,v:k}):y.splice($+1,0,{t:_,v:k})}y.length>a&&y.pop()}}c.push(y)}n[s]=d(c),s--}function d(h){let c=[];for(let f=0;f<h.length;f++)h[f][0].t!==0&&(f>0&&h[f-1][0].t===h[f][0].t||c.push(h[f].map(b=>({t:l(b.t),mean:b.v}))));return c}return n}function by(e,t){var r;Je(e);let i=t?.docDirs??[{block:"tb",inline:"lr"},{block:"rl",inline:"tb"}],n={block:"tb",inline:"lr"},s={inline:[1,0],block:[0,1]},a={inline:[1,0],block:[0,1]};if(e.length===0)return{columns:[],parragraphs:[],readingDir:n,angle:{reading:{inline:0,block:90},angle:0}};let u=[{box:[[Number.NEGATIVE_INFINITY,Number.NEGATIVE_INFINITY],[Number.POSITIVE_INFINITY,Number.NEGATIVE_INFINITY],[Number.POSITIVE_INFINITY,Number.POSITIVE_INFINITY],[Number.NEGATIVE_INFINITY,Number.POSITIVE_INFINITY]],type:"none"}],l=0;function d(z){let M=c.center(z);for(let W=u.length-1;W>=0;W--){let F=u[W].box;if(M[0]>=F[0][0]&&M[0]<=F[1][0]&&M[1]>=F[0][1]&&M[1]<=F[3][1])return W}return l}let h={center:(z,M)=>[(z[0]+M[0])/2,(z[1]+M[1])/2],disByV:(z,M,W)=>Math.abs(W==="block"?f.dotMup(z,a.block)-f.dotMup(M,a.block):f.dotMup(z,a.inline)-f.dotMup(M,a.inline)),compare:(z,M,W)=>W==="block"?f.dotMup(z,a.block)-f.dotMup(M,a.block):f.dotMup(z,a.inline)-f.dotMup(M,a.inline),toInline:z=>f.dotMup(z,a.inline),toBlock:z=>f.dotMup(z,a.block)},c={inlineStart:z=>h.center(z[0],z[3]),inlineEnd:z=>h.center(z[1],z[2]),blockStart:z=>h.center(z[0],z[1]),blockEnd:z=>h.center(z[2],z[3]),inlineSize:z=>z[1][0]-z[0][0],blockSize:z=>z[3][1]-z[0][1],inlineStartDis:(z,M)=>h.disByV(z[0],M[0],"inline"),inlineEndDis:(z,M)=>h.disByV(z[1],M[1],"inline"),blockGap:(z,M)=>h.disByV(z[0],M[3],"block"),inlineCenter:z=>(z[2][0]+z[0][0])/2,blockCenter:z=>(z[2][1]+z[0][1])/2,inlineStartCenter:z=>c.inlineStart(z),center:z=>h.center(z[0],z[2])},f={fromPonts:(z,M)=>[z[0]-M[0],z[1]-M[1]],dotMup:(z,M)=>z[0]*M[0]+z[1]*M[1],numMup:(z,M)=>[z[0]*M,z[1]*M],add:(z,M)=>[z[0]+M[0],z[1]+M[1]]};function b(z){let M=0,W=0,F=[];for(let[oe,se]of z.entries()){let ye=se>180?se-180:se,Te=ye-180,qe=oe===0?ye:Math.abs(Te-M)<Math.abs(ye-M)?Te:ye;F.push(qe),M=(M*W+qe)/(W+1),W++}return{av:M,l:F}}function y(z,M){return Math.abs(z-M)<45||Math.abs(z-(M-180))<45||Math.abs(z-180-M)<45}function _(z){z.sort((W,F)=>W-F);let M=Math.floor(z.length/2);return z.length%2===0?(z[M-1]+z[M])/2:z[M]}function k(z){return z==="lr"||z==="rl"?"x":"y"}function $(z,M){let W=Number.POSITIVE_INFINITY,F=-1;for(let oe=0;oe<z.length;oe++){let se=M(z[oe]);se<W&&(W=se,F=oe)}return z[F]}let w={lr:[1,0],rl:[-1,0],tb:[0,1],bt:[0,-1]};function I(z,M){let W=w[z.inline],F=w[z.block],oe=w[M.inline],se=w[M.block],ye=[f.dotMup(oe,W),f.dotMup(oe,F)],Te=[f.dotMup(se,W),f.dotMup(se,F)];return qe=>[f.dotMup(qe,ye),f.dotMup(qe,Te)]}function S(z,M){let W=I(z,M);return{b:F=>{for(let oe of F){let[se,ye]=W(oe);oe[0]=se,oe[1]=ye}},p:W}}function T(z){return M=>{let W=[[0,0],[0,0],[0,0],[0,0]];for(let F=0;F<z.length;F++)W[F]=M[z[F]];return W}}function C(z,M){return Math.sqrt((z[0]-M[0])**2+(z[1]-M[1])**2)}function A(z){let M=z.flatMap(ze=>ze.map(Se=>Se)),W=Math.min(...M.map(ze=>f.dotMup(ze,a.inline))),F=Math.max(...M.map(ze=>f.dotMup(ze,a.inline))),oe=Math.min(...M.map(ze=>f.dotMup(ze,a.block))),se=Math.max(...M.map(ze=>f.dotMup(ze,a.block))),ye=f.add(f.numMup(a.inline,W),f.numMup(a.block,oe)),Te=f.numMup(a.inline,F-W),qe=f.numMup(a.block,se-oe);return[ye,f.add(ye,Te),f.add(f.add(ye,Te),qe),f.add(ye,qe)]}function x(z){let M=null,W=Number.POSITIVE_INFINITY;for(let qe in Ne){let ze=Ne[qe].src.at(-1);if(!ze)continue;let Se=C(z.box[0],ze.box[0]);Se<W&&(M=Number(qe),W=Se)}if(M===null){Ne.push({src:[z]});return}let F=Ne[M].src.at(-1),oe=c.inlineSize(z.box),se=c.inlineSize(F.box),ye=Math.min(oe,se),Te=c.blockSize(z.box);if(!((c.inlineStartDis(z.box,F.box)<3*Te||c.inlineEndDis(z.box,F.box)<3*Te||h.disByV(c.center(z.box),c.center(F.box),"inline")<ye*.4)&&c.blockGap(z.box,F.box)<Te*1.1)){Ne.push({src:[z]});return}Ne[M].src.push(z)}function P(z){var M,W;let F=new RegExp("\\p{Ideographic}","u"),oe=/[。，！？；：“”‘’《》、【】（）…—]/,se={box:A(z.map(ye=>ye.box)),text:"",mean:Fo(z.map(ye=>[ye.mean,ye.text.length])),style:z[0].style};for(let ye of z){let Te=se.text.at(-1);Te&&(!Te.match(F)&&!Te.match(oe)||!((M=ye.text.at(0))!=null&&M.match(F))&&!((W=ye.text.at(0))!=null&&W.match(oe)))&&(se.text+=" "),se.text+=ye.text}return se}function V(z){z.sort((M,W)=>{let F=M.src.at(0)?c.blockSize(M.src.at(0).box):2;return h.disByV(c.blockStart(M.outerBox),c.blockStart(W.outerBox),"block")<F?h.compare(c.inlineStart(M.outerBox),c.inlineStart(W.outerBox),"inline"):h.compare(c.blockStart(M.outerBox),c.blockStart(W.outerBox),"block")})}if(t!=null&&t.columnsTip)for(let z of t.columnsTip)u.push(structuredClone(z));let K={inline:0,block:90},H=e.map(z=>{let M=z.box,W=M[1][0]-M[0][0],F=M[3][1]-M[0][1],oe={x:0,y:0};if(W<F){let se=f.fromPonts(h.center(M[2],M[3]),h.center(M[0],M[1]));oe={x:se[0],y:se[1]}}else{let se=f.fromPonts(h.center(M[1],M[2]),h.center(M[0],M[3]));oe={x:se[0],y:se[1]}}return ti(Math.atan2(oe.y,oe.x)*(180/Math.PI))}),j=b(H),de=H.filter(z=>y(z,j.av)),O=_(de),L=_(de.map(z=>Math.abs(z-O))),ne=de.filter(z=>Math.abs((z-O)/(L*1.4826))<2),re=ti(b(ne).av);Je("dir0",H,j,de,ne,re);let X=ti(re+90),pe=y(re,0)?"x":"y",U=y(X,90)?"y":"x",ie=i.find(z=>pe===k(z.inline)&&U===k(z.block))??i.at(0);ie&&(n.block=ie.block,n.inline=ie.inline);let J={lr:0,rl:180,tb:90,bt:270};K.inline=$([re,re-360,re-180,re+180],z=>Math.abs(z-J[n.inline])),K.block=$([X,X-360,X-180,X+180],z=>Math.abs(z-J[n.block])),s.inline=[Math.cos(K.inline*(Math.PI/180)),Math.sin(K.inline*(Math.PI/180))],s.block=[Math.cos(K.block*(Math.PI/180)),Math.sin(K.block*(Math.PI/180))],Je("dir",n,K,s,re,X);let Y=[[n.inline[0],n.block[0]],[n.inline[1],n.block[0]],[n.inline[1],n.block[1]],[n.inline[0],n.block[1]]].map(([z,M])=>({lt:0,rt:1,rb:2,lb:3})[z==="l"||z==="r"?z+M:M+z]),xe=S({inline:"lr",block:"tb"},n),Pe=T(Y),Be=e.map(z=>{let M=Pe(z.box);return xe.b(M),{...z,box:M}});for(let z of u)z.box=Pe(z.box),xe.b(z.box);a.inline=xe.p(s.inline),a.block=xe.p(s.block),Je("\u76F8\u5BF9\u5750\u6807\u7CFB",a);let Ue=Be.sort((z,M)=>h.compare(c.blockStart(z.box),c.blockStart(M.box),"block")),ge=[];for(let z of Ue){let M=d(z.box),W=(r=ge.at(-1))==null?void 0:r.line.at(-1);if(!W){ge.push({line:[{src:z,colId:M}]});continue}let F=c.center(z.box),oe=c.center(W.src.box);if(h.disByV(F,oe,"block")<.5*c.blockSize(z.box)){let se=ge.at(-1);se?se.line.push({src:z,colId:M}):ge.push({line:[{src:z,colId:M}]})}else ge.push({line:[{src:z,colId:M}]})}let Ie=[];for(let z of ge){if(z.line.length===1){Ie.push({src:z.line[0].src,colId:z.line[0].colId});continue}let M=Yi(z.line.map(F=>c.blockSize(F.src.box)));z.line.sort((F,oe)=>h.compare(c.inlineStart(F.src.box),c.inlineStart(oe.src.box),"inline"));let W=z.line.at(0);for(let F of z.line.slice(1)){let oe=c.inlineEnd(W.src.box),se=c.inlineStart(F.src.box);u[F.colId].type==="table"||F.colId!==W.colId||h.toInline(se)-h.toInline(oe)>M?(Ie.push({...W}),W=F):(W.src.text+=F.src.text,W.src.mean=(W.src.mean+F.src.mean)/2,W.src.box=A([W.src.box,F.src.box]))}Ie.push({...W})}let Ne=[],it=[],gt=[];for(let z of Ie)if(z.colId===l)it.push(z);else{let M=gt.find(W=>W.colId===z.colId);M?M.src.push(z.src):gt.push({src:[z.src],type:u[z.colId].type,colId:z.colId})}it.sort((z,M)=>h.compare(c.blockStart(z.src.box),c.blockStart(M.src.box),"block"));for(let z of it)x(z.src);let Fe=[];for(let[z,M]of Ne.entries()){let W=M.src,F=A(W.map(Te=>Te.box)),oe=c.blockCenter(F),se=c.inlineSize(F);if(z===0){Fe.push({smallCol:[{src:W,outerBox:F,x:oe,w:se}]});continue}let ye=Fe.find(Te=>{let qe=Te.smallCol.at(-1),ze=c.blockSize(W.at(0).box);return c.inlineStartDis(qe.outerBox,F)<3*ze&&c.inlineEndDis(qe.outerBox,F)<3*ze&&c.blockGap(F,qe.outerBox)<ze*2.1});ye?ye.smallCol.push({src:W,outerBox:F,x:oe,w:se}):Fe.push({smallCol:[{src:W,outerBox:F,x:oe,w:se}]})}for(let z of Fe)z.smallCol.sort((M,W)=>h.compare(c.blockStart(M.outerBox),c.blockStart(W.outerBox),"block"));for(let z of gt)z.src.sort((M,W)=>h.compare(c.blockStart(M.box),c.blockStart(W.box),"block"));let ke=[];for(let z of Fe){let M=A(z.smallCol.map(F=>F.outerBox)),W=z.smallCol.flatMap(F=>F.src);ke.push({src:W,outerBox:M,type:"none"})}V(ke);let xt=[];for(let z of ke){let M=xt.at(-1);if(!M){xt.push(z);continue}if(M.type!=="none"){xt.push(z);continue}let W=M.outerBox,F=c.blockSize(z.src[0].box);M.src.length===1&&c.inlineStartDis(W,z.outerBox)<3*F||z.src.length===1&&c.inlineStartDis(W,z.outerBox)<3*F||c.inlineStartDis(W,z.outerBox)<3*F&&c.inlineEndDis(W,z.outerBox)<3*F?(M.src.push(...z.src),M.outerBox=A(M.src.map(oe=>oe.box))):xt.push(z)}let dr=!1,nt=[];for(let z of xt){let M=nt.at(-1),W={...z,reCal:!1};if(!M){nt.push(W);continue}let F=c.blockSize(W.src.at(0).box);h.compare(c.blockEnd(W.outerBox),c.blockEnd(M.outerBox),"block")<0&&(c.inlineStartDis(M.outerBox,W.outerBox)<3*F||c.inlineEndDis(M.outerBox,W.outerBox)<3*F)?(M.src.push(...W.src),M.reCal=!0,dr=!0):nt.push(W)}for(let z of nt)z.reCal&&(z.src.sort((M,W)=>h.compare(c.blockStart(M.box),c.blockStart(W.box),"block")),z.outerBox=A(z.src.map(M=>M.box)));gt.length&&(dr=!0);for(let z of gt){let M=A(z.src.map(F=>F.box)),W=z.src;nt.push({src:W,outerBox:M,type:z.type,reCal:!1})}dr&&V(nt);let at=S(n,{inline:"lr",block:"tb"}),At=nt.map(z=>{let M=z.src,W=[];if(z.type==="auto"||z.type==="none"){let se={};for(let Se=1;Se<M.length;Se++){let Ke=M[Se-1].box,kt=M[Se].box,yt=h.disByV(c.center(kt),c.center(Ke),"block");se[yt]||(se[yt]=0),se[yt]++}let ye=Yi(M.map(Se=>c.blockSize(Se.box))),Te=[[]];for(let Se of Object.keys(se).map(Ke=>Number(Ke)).sort()){let Ke=Te.at(-1),kt=Ke.at(-1);kt!==void 0?Math.abs(kt-Se)<ye*.5?Ke.push(Se):Te.push([]):Ke.push(Se)}let qe=Te.map(Se=>Yi(Se)).sort((Se,Ke)=>Se-Ke).at(0)||0;Je("d",se,Te,qe),W.push([M[0]]);let ze=M[0];for(let Se=1;Se<M.length;Se++){let Ke=f.add(f.add(c.inlineStartCenter(ze.box),f.numMup(a.block,qe)),f.numMup(a.inline,-c.inlineStartDis(ze.box,z.outerBox))),kt=c.inlineStartCenter(M[Se].box),yt=c.blockSize(M[Se].box);if(c.inlineEndDis(ze.box,z.outerBox)>2*yt||C(Ke,kt)>yt*.5)W.push([M[Se]]);else{let pr=W.at(-1);pr?pr.push(M[Se]):W.push([M[Se]])}ze=M[Se]}}else(z.type==="table"||z.type==="raw"||z.type==="raw-blank")&&W.push(M);for(let se of M)at.b(se.box);at.b(z.outerBox);let F=[];for(let[se,ye]of Y.entries())F[ye]=se;let oe=T(F);for(let se of M)se.box=oe(se.box);return z.outerBox=oe(z.outerBox),Je(W),{src:M,outerBox:z.outerBox,parragraphs:W.map(se=>({src:se,parse:P(se)}))}}),Wr=At.flatMap(z=>z.parragraphs.map(M=>M.parse)),je=0;return n.inline==="lr"&&(je=K.inline),n.inline==="rl"&&(je=K.inline-180),n.block==="lr"&&(je=K.block),n.block==="rl"&&(je=K.block-180),Je("angle",je),{columns:At,parragraphs:Wr,readingDir:n,angle:{reading:K,angle:je}}}function Yi(e){return e.reduce((t,r)=>t+r,0)/e.length}function Fo(e){let t=e.map(i=>i[1]).reduce((i,n)=>i+n,0),r=0;for(let i of e)r+=i[0]*i[1]/t;return r}function ti(e){return(e%360+360)%360}function jo(e,t){let r=ti(t);if(r===0)return e;if(![90,180,270].includes(r))throw new Error("\u53EA\u652F\u630190\u5EA6\u7684\u65CB\u8F6C");let i=new Uint8ClampedArray(e.height*e.width*4);for(let a=0;a<e.height;a++)for(let u=0;u<e.width;u++){let l=a*e.width+u,d=r===90?u*e.height+(e.height-a-1):r===180?e.width-u-1+(e.height-a-1)*e.width:(e.width-u-1)*e.height+a;i.set(e.data.slice(l*4,l*4+4),d*4)}let n=r===90||r===270?e.height:e.width,s=r===90||r===270?e.width:e.height;return ni(i,n,s)}function _y(e,t="",r,i,n){if(!$t)return;let s=document.querySelector(`#${i}`).getContext("2d");s.beginPath(),s.strokeStyle=r,s.moveTo(e[0][0],e[0][1]),s.lineTo(e[1][0],e[1][1]),s.lineTo(e[2][0],e[2][1]),s.lineTo(e[3][0],e[3][1]),s.lineTo(e[0][0],e[0][1]),s.stroke(),s.strokeStyle="black",s.strokeText(t,e[0][0],e[0][1])}var M0,R0,Uo,Vo,ri,ii,Kt,Rt,$t,Ji,K0,ni,Ko=Do(()=>{M0=Object.defineProperty,R0=(e,t,r)=>t in e?M0(e,t,{enumerable:!0,configurable:!0,writable:!0,value:r}):e[t]=r,Uo=(e,t,r)=>R0(e,typeof t!="symbol"?t+"":t,r),Vo=(e,t)=>new OffscreenCanvas(e,t);ri=class{constructor(t){Uo(this,"tl",[]),Uo(this,"name"),this.name=t}l(t){let r=performance.now();this.tl.push({t,n:r});let i=[];for(let s=1;s<this.tl.length;s++){let a=this.tl[s].n-this.tl[s-1].n,u=this.tl[s-1].t,l=i.find(d=>d.n===u);l?(l.c++,l.d+=a):i.push({d:a,n:u,c:1})}let n=[];for(let s of i){let a=s.c>1?`${s.n}x${s.c}`:s.n;n.push(`${a} ${s.d}`)}n.push(this.tl.at(-1).t),console.log(`${this.name} ${i.map(s=>s.d).reduce((s,a)=>s+a,0)}ms: `,n.join(" "))}};ii=[{dx:1,dy:0},{dx:1,dy:-1},{dx:0,dy:-1},{dx:-1,dy:-1},{dx:-1,dy:0},{dx:-1,dy:1},{dx:0,dy:1},{dx:1,dy:1}];Kt=new ri("t"),Rt=new ri("af_det"),$t=!1,Ji=!1,K0=null;ni=(e,t,r)=>new ImageData(e,t,r)});var Ka={};B0(Ka,{InferenceSession:()=>$a,TRACE:()=>qr,TRACE_EVENT_BEGIN:()=>Lt,TRACE_EVENT_END:()=>Wt,TRACE_FUNC_BEGIN:()=>mt,TRACE_FUNC_END:()=>tt,Tensor:()=>ft,default:()=>Lb,env:()=>Oe,registerBackend:()=>nr});async function Yo(e={}){var t=e,r=!!globalThis.window,i=!!globalThis.WorkerGlobalScope,n=i&&self.name?.startsWith("em-pthread");t.mountExternalData=(o,p)=>{o.startsWith("./")&&(o=o.substring(2)),(t.ad||(t.ad=new Map)).set(o,p)},t.unmountExternalData=()=>{delete t.ad,delete t.Yd,delete t.Xd,delete t.be},globalThis.SharedArrayBuffer??new WebAssembly.Memory({initial:0,maximum:0,shared:!0}).buffer.constructor;let s=o=>async(...p)=>{try{if(t.$c)throw Error("Session already started");let g=t.$c={Nd:p[0],errors:[]},m=await o(...p);if(t.$c!==g)throw Error("Session mismatch");t.hd?.flush();let v=g.errors;if(0<v.length){let E=await Promise.all(v);if(E=E.filter(B=>B),0<E.length)throw Error(E.join(`
`))}return m}finally{t.$c=null}};t.jsepInit=(o,p)=>{if(o==="webgpu"){[t.hd,t.Dd,t.Hd,t.jd,t.Gd,t.bc,t.Id,t.Kd,t.Ed,t.Fd,t.Jd]=p;let g=t.hd;t.jsepRegisterBuffer=(m,v,E,B)=>g.registerBuffer(m,v,E,B),t.jsepGetBuffer=m=>g.getBuffer(m),t.jsepCreateDownloader=(m,v,E)=>g.createDownloader(m,v,E),t.jsepOnCreateSession=m=>{g.onCreateSession(m)},t.jsepOnReleaseSession=m=>{g.onReleaseSession(m)},t.jsepOnRunStart=m=>g.onRunStart(m),t.Ld=(m,v)=>{g.upload(m,v)}}else if(o==="webnn"){let g=p[0];[t.Vd,t.vd,t.webnnEnsureTensor,t.wd,t.webnnDownloadTensor,t.Ud,t.webnnEnableTraceEvent]=p.slice(1),t.webnnReleaseTensorId=t.vd,t.webnnUploadTensor=t.wd,t.webnnRegisterMLContext=t.Ud,t.webnnOnRunStart=m=>g.onRunStart(m),t.webnnOnRunEnd=g.onRunEnd.bind(g),t.webnnOnReleaseSession=m=>{g.onReleaseSession(m)},t.webnnCreateMLTensorDownloader=(m,v)=>g.createMLTensorDownloader(m,v),t.webnnRegisterMLTensor=(m,v,E,B)=>g.registerMLTensor(m,v,E,B),t.webnnCreateMLContext=m=>g.createMLContext(m),t.webnnRegisterGraphInput=g.registerGraphInput.bind(g),t.webnnIsGraphInput=g.isGraphInput.bind(g),t.webnnRegisterGraphOutput=g.registerGraphOutput.bind(g),t.webnnIsGraphOutput=g.isGraphOutput.bind(g),t.webnnCreateTemporaryTensor=g.createTemporaryTensor.bind(g),t.webnnIsGraphInputOutputTypeSupported=g.isGraphInputOutputTypeSupported.bind(g)}};let a=()=>{let o=p=>(...g)=>{let m=_t;return g=p(...g),_t!=m?new Promise((v,E)=>{Ni={resolve:v,reject:E}}):g};(()=>{for(let p of["_OrtAppendExecutionProvider","_OrtCreateSession","_OrtRun","_OrtRunWithBinding","_OrtBindInput"])t[p]=o(t[p])})(),s!==void 0&&(t._OrtRun=s(t._OrtRun),t._OrtRunWithBinding=s(t._OrtRunWithBinding)),a=void 0};t.asyncInit=()=>{a?.()};var u,l,d=(o,p)=>{throw p},h=ht.url,c="";if(r||i){try{c=new URL(".",h).href}catch{}i&&(l=o=>{var p=new XMLHttpRequest;return p.open("GET",o,!1),p.responseType="arraybuffer",p.send(null),new Uint8Array(p.response)}),u=async o=>{if(A(o))return new Promise((g,m)=>{var v=new XMLHttpRequest;v.open("GET",o,!0),v.responseType="arraybuffer",v.onload=()=>{v.status==200||v.status==0&&v.response?g(v.response):m(v.status)},v.onerror=m,v.send(null)});var p=await fetch(o,{credentials:"same-origin"});if(p.ok)return p.arrayBuffer();throw Error(p.status+" : "+p.url)}}var f,b,y,_,k,$,w=console.log.bind(console),I=console.error.bind(console),S=w,T=I,C=!1,A=o=>o.startsWith("file://");function x(){oe.buffer!=K.buffer&&J()}if(n){let o=function(p){try{var g=p.data,m=g.Vc;if(m==="load"){let v=[];self.onmessage=E=>v.push(E),$=()=>{postMessage({Vc:"loaded"});for(let E of v)o(E);self.onmessage=o};for(let E of g.Ad)t[E]&&!t[E].proxy||(t[E]=(...B)=>{postMessage({Vc:"callHandler",yd:E,args:B})},E=="print"&&(S=t[E]),E=="printErr"&&(T=t[E]));oe=g.Rd,J(),b=g.Sd,Be(),Qr()}else if(m==="run"){(function(v){var E=(x(),L)[v+52>>>2>>>0];v=(x(),L)[v+56>>>2>>>0],Gs(E,E-v),he(E)})(g.Uc),Li(g.Uc,0,0,1,0,0),M(),Bi(g.Uc),V||(Ps(),V=!0);try{se(g.Pd,g.ed)}catch(v){if(v!="unwind")throw v}}else g.target!=="setimmediate"&&(m==="checkMailbox"?V&&Hr():m&&(T(`worker: received unknown command ${m}`),T(g)))}catch(v){throw Us(),v}};var P=o,V=!1;self.onunhandledrejection=p=>{throw p.reason||p},self.onmessage=o}var K,H,j,de,O,L,ne,re,X,pe,U,ie=!1;function J(){var o=oe.buffer;t.HEAP8=K=new Int8Array(o),j=new Int16Array(o),t.HEAPU8=H=new Uint8Array(o),de=new Uint16Array(o),t.HEAP32=O=new Int32Array(o),t.HEAPU32=L=new Uint32Array(o),ne=new Float32Array(o),re=new Float64Array(o),X=new BigInt64Array(o),pe=new BigUint64Array(o)}function Y(){ie=!0,n?$():It.ub()}function xe(o){throw T(o="Aborted("+o+")"),C=!0,o=new WebAssembly.RuntimeError(o+". Build with -sASSERTIONS for more info."),k?.(o),o}function Pe(){return{a:{ma:Hg,hb:Gg,g:qe,J:Se,f:xm,o:km,i:Sm,$:Im,b:Tm,S:Em,Ha:Ya,n:zm,aa:es,Ya:ts,Da:rs,Fa:is,Za:ns,Wa:as,Pa:ss,Va:os,ka:us,Ea:ls,Ba:ds,Xa:ps,Ca:cs,cb:Cm,fa:Om,wa:Bm,ua:Rm,ea:Dm,N:Pm,H:Um,va:qm,_:jm,xa:Km,Sa:Zm,za:Xm,Ia:Qm,sa:Jm,ga:eg,Ra:Bi,$a:tg,Q:ag,r:dg,c:Ai,ib:pg,y:cg,M:hg,D:fg,l:mg,s:ws,jb:gg,I:yg,R:bg,j:_g,u:wg,q:$g,k:vg,Ma:xg,Na:kg,Oa:Sg,Ka:ks,La:Ss,ta:Is,eb:Tg,bb:Cg,v:Ag,ba:Og,ha:Bg,ab:Eg,V:Mg,_a:Rg,Aa:Ng,F:Ig,U:Dg,la:Yr,ya:Ug,gb:Pg,fb:qg,Ta:Cs,Ua:As,Ga:nt,T:Os,Ja:Bs,ja:Ms,Qa:Rs,ia:Ns,lb:E0,na:x0,mb:T0,oa:v0,G:p0,e:Zg,t:jg,w:Fg,B:a0,nb:_0,Z:b0,x:Qg,pa:w0,X:k0,ca:y0,ob:g0,pb:m0,O:s0,qb:h0,qa:f0,rb:c0,L:l0,Y:$0,d:Kg,A:Xg,m:Yg,kb:z0,p:e0,z:t0,C:Jg,E:r0,K:o0,ra:d0,P:S0,da:u0,W:I0,sb:n0,tb:i0,h:Wg,a:oe,db:xt}}}async function Be(){function o(m,v){var E=It=m.exports;m={};for(let[B,D]of Object.entries(E))typeof D=="function"?(E=rg(D),m[B]=E):m[B]=D;return It=m,It=function(){var B=It,D=Z=>ce=>Z(ce)>>>0,G=Z=>()=>Z()>>>0;return(B=Object.assign({},B)).vb=D(B.vb),B.Zb=G(B.Zb),B.$b=D(B.$b),B.nc=D(B.nc),B.oc=G(B.oc),B.sc=D(B.sc),B}(),Wr.push(It.ac),Ds=(m=It).vb,Ps=m.wb,t._OrtInit=m.xb,t._OrtGetLastError=m.yb,t._OrtCreateSessionOptions=m.zb,t._OrtAppendExecutionProvider=m.Ab,t._OrtAddFreeDimensionOverride=m.Bb,t._OrtAddSessionConfigEntry=m.Cb,t._OrtReleaseSessionOptions=m.Db,t._OrtCreateSession=m.Eb,t._OrtReleaseSession=m.Fb,t._OrtGetInputOutputCount=m.Gb,t._OrtGetInputOutputMetadata=m.Hb,t._OrtFree=m.Ib,t._OrtCreateTensor=m.Jb,t._OrtGetTensorData=m.Kb,t._OrtReleaseTensor=m.Lb,t._OrtCreateRunOptions=m.Mb,t._OrtAddRunConfigEntry=m.Nb,t._OrtReleaseRunOptions=m.Ob,t._OrtCreateBinding=m.Pb,t._OrtBindInput=m.Qb,t._OrtBindOutput=m.Rb,t._OrtClearBoundOutputs=m.Sb,t._OrtReleaseBinding=m.Tb,t._OrtRunWithBinding=m.Ub,t._OrtRun=m.Vb,t._OrtEndProfiling=m.Wb,t._JsepOutput=m.Xb,t._JsepGetNodeName=m.Yb,Xr=m.Zb,wt=t._free=m._b,wr=t._malloc=m.$b,Li=m.cc,Us=m.dc,qs=m.ec,Ls=m.fc,Wi=m.gc,Ws=m.hc,Vs=m.ic,me=m.jc,$r=m.kc,Gs=m.lc,he=m.mc,Vi=m.nc,fe=m.oc,Hs=m.pc,Gi=m.qc,Fs=m.rc,js=m.sc,Ks=m.tc,Hi=m.uc,Zs=m.vc,Ys=m.wc,Xs=m.xc,Qs=m.yc,Js=m.zc,eo=m.Ac,to=m.Bc,ro=m.Cc,io=m.Dc,no=m.Ec,ao=m.Fc,so=m.Gc,oo=m.Hc,uo=m.Ic,lo=m.Jc,po=m.Kc,co=m.Lc,ho=m.Mc,fo=m.Nc,mo=m.Oc,go=m.Pc,yo=m.Qc,bo=m.Sc,_o=m.Tc,wo=m.cd,$o=m.dd,vo=m.id,xo=m.nd,ko=m.od,So=m.pd,Io=m.qd,To=m.rd,Eo=m.sd,zo=m.td,Co=m.ud,Ao=m.zd,Oo=m.Zd,Bo=m._d,Mo=m.$d,Ro=m.ae,b=v,It}var p,g=Pe();return t.instantiateWasm?new Promise(m=>{t.instantiateWasm(g,(v,E)=>{m(o(v,E))})}):n?o(new WebAssembly.Instance(b,Pe()),b):(U??(U=t.locateFile?t.locateFile?t.locateFile("ort-wasm-simd-threaded.jsep.wasm",c):c+"ort-wasm-simd-threaded.jsep.wasm":new URL("ort-wasm-simd-threaded.jsep.wasm",ht.url).href),p=await async function(m){var v=U;if(!f&&!A(v))try{var E=fetch(v,{credentials:"same-origin"});return await WebAssembly.instantiateStreaming(E,m)}catch(B){T(`wasm streaming compile failed: ${B}`),T("falling back to ArrayBuffer instantiation")}return async function(B,D){try{var G=await async function(Z){if(!f)try{var ce=await u(Z);return new Uint8Array(ce)}catch{}if(Z==U&&f)Z=new Uint8Array(f);else{if(!l)throw"both async and sync fetching of the wasm failed";Z=l(Z)}return Z}(B);return await WebAssembly.instantiate(G,D)}catch(Z){T(`failed to asynchronously prepare wasm: ${Z}`),xe(Z)}}(v,m)}(g),o(p.instance,p.module))}class Ue{constructor(p){Po(this,"name","ExitStatus");this.message=`Program terminated with exit(${p})`,this.status=p}}var ge=o=>{o.terminate(),o.onmessage=()=>{}},Ie=[],Ne=0,it=null,gt=o=>{at.length==0&&(F(),W(at[0]));var p=at.pop();if(!p)return 6;At.push(p),je[o.Uc]=p,p.Uc=o.Uc;var g={Vc:"run",Pd:o.Od,ed:o.ed,Uc:o.Uc};return p.postMessage(g,o.md),0},Fe=0,ke=(o,p,...g)=>{var m,v=16*g.length,E=fe(),B=Vi(v),D=B>>>3;for(m of g)typeof m=="bigint"?((x(),X)[D++>>>0]=1n,(x(),X)[D++>>>0]=m):((x(),X)[D++>>>0]=0n,(x(),re)[D++>>>0]=m);return o=qs(o,0,v,B,p),he(E),o};function xt(o){if(n)return ke(0,1,o);if(y=o,!(0<Fe)){for(var p of At)ge(p);for(p of at)ge(p);at=[],At=[],je={},C=!0}d(0,new Ue(o))}function dr(o){if(n)return ke(1,0,o);nt(o)}var nt=o=>{if(y=o,n)throw dr(o),"unwind";xt(o)},at=[],At=[],Wr=[],je={},z=o=>{var p=o.Uc;delete je[p],at.push(o),At.splice(At.indexOf(o),1),o.Uc=0,Ls(p)};function M(){Wr.forEach(o=>o())}var W=o=>new Promise(p=>{o.onmessage=v=>{var E=v.data;if(v=E.Vc,E.bd&&E.bd!=Xr()){var B=je[E.bd];B?B.postMessage(E,E.md):T(`Internal error! Worker sent a message "${v}" to target pthread ${E.bd}, but that thread no longer exists!`)}else v==="checkMailbox"?Hr():v==="spawnThread"?gt(E):v==="cleanupThread"?Gr(()=>{z(je[E.Qd])}):v==="loaded"?(o.loaded=!0,p(o)):E.target==="setimmediate"?o.postMessage(E):v==="uncaughtException"?o.onerror(E.error):v==="callHandler"?t[E.yd](...E.args):v&&T(`worker sent an unknown command ${v}`)},o.onerror=v=>{throw T(`worker sent an error! ${v.filename}:${v.lineno}: ${v.message}`),v};var g,m=[];for(g of[])t.propertyIsEnumerable(g)&&m.push(g);o.postMessage({Vc:"load",Ad:m,Rd:oe,Sd:b})});function F(){var o=new Worker((()=>{let p=URL;return ht.url>"file:"&&ht.url<"file;"?new p("ort.bundle.min.mjs",ht.url):new URL(ht.url)})(),{type:"module",workerData:"em-pthread",name:"em-pthread"});at.push(o)}var oe,se=(o,p)=>{Fe=0,o=Hi(o,p),0<Fe?y=o:Wi(o)},ye=[],Te=0;function qe(o){var p=new yt(o>>>=0);return(x(),K)[p.Wc+12>>>0]==0&&(Ke(p,!0),Te--),kt(p,!1),ye.push(p),js(o)}var ze=0,Se=()=>{me(0,0);var o=ye.pop();Hs(o.gd),ze=0};function Ke(o,p){p=p?1:0,(x(),K)[o.Wc+12>>>0]=p}function kt(o,p){p=p?1:0,(x(),K)[o.Wc+13>>>0]=p}class yt{constructor(p){this.gd=p,this.Wc=p-24}}var pr=o=>{var p=ze;if(!p)return $r(0),0;var g=new yt(p);(x(),L)[g.Wc+16>>>2>>>0]=p;var m=(x(),L)[g.Wc+4>>>2>>>0];if(!m)return $r(0),p;for(var v of o){if(v===0||v===m)break;if(Fs(v,m,g.Wc+16))return $r(v),p}return $r(m),p};function xm(){return pr([])}function km(o){return pr([o>>>0])}function Sm(o,p,g,m){return pr([o>>>0,p>>>0,g>>>0,m>>>0])}var Im=()=>{var o=ye.pop();o||xe("no exception to throw");var p=o.gd;throw(x(),K)[o.Wc+13>>>0]==0&&(ye.push(o),kt(o,!0),Ke(o,!1),Te++),Gi(p),ze=p};function Tm(o,p,g){var m=new yt(o>>>=0);throw p>>>=0,g>>>=0,(x(),L)[m.Wc+16>>>2>>>0]=0,(x(),L)[m.Wc+4>>>2>>>0]=p,(x(),L)[m.Wc+8>>>2>>>0]=g,Gi(o),Te++,ze=o}var Em=()=>Te;function Za(o,p,g,m){return n?ke(2,1,o,p,g,m):Ya(o,p,g,m)}function Ya(o,p,g,m){if(o>>>=0,p>>>=0,g>>>=0,m>>>=0,!globalThis.SharedArrayBuffer)return 6;var v=[];return n&&v.length===0?Za(o,p,g,m):(o={Od:g,Uc:o,ed:m,md:v},n?(o.Vc="spawnThread",postMessage(o,v),0):gt(o))}function zm(o){throw ze||(ze=o>>>0),ze}var Xa=globalThis.TextDecoder&&new TextDecoder,Qa=(o,p,g,m)=>{if(g=p+g,m)return g;for(;o[p]&&!(p>=g);)++p;return p},Ja=(o,p=0,g,m)=>{if(16<(g=Qa(o,p>>>=0,g,m))-p&&o.buffer&&Xa)return Xa.decode(o.buffer instanceof ArrayBuffer?o.subarray(p,g):o.slice(p,g));for(m="";p<g;){var v=o[p++];if(128&v){var E=63&o[p++];if((224&v)==192)m+=String.fromCharCode((31&v)<<6|E);else{var B=63&o[p++];65536>(v=(240&v)==224?(15&v)<<12|E<<6|B:(7&v)<<18|E<<12|B<<6|63&o[p++])?m+=String.fromCharCode(v):(v-=65536,m+=String.fromCharCode(55296|v>>10,56320|1023&v))}}else m+=String.fromCharCode(v)}return m},De=(o,p,g)=>(o>>>=0)?Ja((x(),H),o,p,g):"";function es(o,p,g){return n?ke(3,1,o,p,g):0}function ts(o,p){if(n)return ke(4,1,o,p)}function rs(o,p){if(n)return ke(5,1,o,p)}function is(o,p,g){if(n)return ke(6,1,o,p,g)}function ns(o,p,g){return n?ke(7,1,o,p,g):0}function as(o,p){if(n)return ke(8,1,o,p)}function ss(o,p,g){if(n)return ke(9,1,o,p,g)}function os(o,p,g,m){if(n)return ke(10,1,o,p,g,m)}function us(o,p,g,m){if(n)return ke(11,1,o,p,g,m)}function ls(o,p,g,m){if(n)return ke(12,1,o,p,g,m)}function ds(o){if(n)return ke(13,1,o)}function ps(o,p){if(n)return ke(14,1,o,p)}function cs(o,p,g){if(n)return ke(15,1,o,p,g)}var Cm=()=>xe(""),bt=o=>{o>>>=0;for(var p="";;){var g=(x(),H)[o++>>>0];if(!g)return p;p+=String.fromCharCode(g)}},zi={},Ci={},Am={},cr=class extends Error{constructor(o){super(o),this.name="BindingError"}};function St(o,p,g={}){return function(m,v,E={}){var B=v.name;if(!m)throw new cr(`type "${B}" must have a positive integer typeid pointer`);if(Ci.hasOwnProperty(m)){if(E.Bd)return;throw new cr(`Cannot register type '${B}' twice`)}Ci[m]=v,delete Am[m],zi.hasOwnProperty(m)&&(v=zi[m],delete zi[m],v.forEach(D=>D()))}(o,p,g)}var hs=(o,p,g)=>{switch(p){case 1:return g?m=>(x(),K)[m>>>0]:m=>(x(),H)[m>>>0];case 2:return g?m=>(x(),j)[m>>>1>>>0]:m=>(x(),de)[m>>>1>>>0];case 4:return g?m=>(x(),O)[m>>>2>>>0]:m=>(x(),L)[m>>>2>>>0];case 8:return g?m=>(x(),X)[m>>>3>>>0]:m=>(x(),pe)[m>>>3>>>0];default:throw new TypeError(`invalid integer width (${p}): ${o}`)}};function Om(o,p,g,m,v){o>>>=0,g>>>=0,p=bt(p>>>0);let E=B=>B;if(m=m===0n){let B=8*g;E=D=>BigInt.asUintN(B,D),v=E(v)}St(o,{name:p,Rc:E,Yc:(B,D)=>(typeof D=="number"&&(D=BigInt(D)),D),Xc:hs(p,g,!m),Zc:null})}function Bm(o,p,g,m){St(o>>>=0,{name:p=bt(p>>>0),Rc:function(v){return!!v},Yc:function(v,E){return E?g:m},Xc:function(v){return this.Rc((x(),H)[v>>>0])},Zc:null})}var fs=[],Ht=[0,1,,1,null,1,!0,1,!1,1];function Ai(o){9<(o>>>=0)&&--Ht[o+1]===0&&(Ht[o]=void 0,fs.push(o))}var Qe=o=>{if(!o)throw new cr(`Cannot use deleted val. handle = ${o}`);return Ht[o]},st=o=>{switch(o){case void 0:return 2;case null:return 4;case!0:return 6;case!1:return 8;default:let p=fs.pop()||Ht.length;return Ht[p]=o,Ht[p+1]=1,p}};function Oi(o){return this.Rc((x(),L)[o>>>2>>>0])}var Mm={name:"emscripten::val",Rc:o=>{var p=Qe(o);return Ai(o),p},Yc:(o,p)=>st(p),Xc:Oi,Zc:null};function Rm(o){return St(o>>>0,Mm)}var Nm=(o,p)=>{switch(p){case 4:return function(g){return this.Rc((x(),ne)[g>>>2>>>0])};case 8:return function(g){return this.Rc((x(),re)[g>>>3>>>0])};default:throw new TypeError(`invalid float width (${p}): ${o}`)}};function Dm(o,p,g){g>>>=0,St(o>>>=0,{name:p=bt(p>>>0),Rc:m=>m,Yc:(m,v)=>v,Xc:Nm(p,g),Zc:null})}function Pm(o,p,g,m,v){o>>>=0,g>>>=0,p=bt(p>>>0);let E=D=>D;if(m===0){var B=32-8*g;E=D=>D<<B>>>B,v=E(v)}St(o,{name:p,Rc:E,Yc:(D,G)=>G,Xc:hs(p,g,m!==0),Zc:null})}function Um(o,p,g){function m(E){var B=(x(),L)[E>>>2>>>0];return E=(x(),L)[E+4>>>2>>>0],new v((x(),K).buffer,E,B)}var v=[Int8Array,Uint8Array,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array,BigInt64Array,BigUint64Array][p];St(o>>>=0,{name:g=bt(g>>>0),Rc:m,Xc:m},{Bd:!0})}var Ot=(o,p,g)=>{var m=(x(),H);if(p>>>=0,0<g){var v=p;g=p+g-1;for(var E=0;E<o.length;++E){var B=o.codePointAt(E);if(127>=B){if(p>=g)break;m[p++>>>0]=B}else if(2047>=B){if(p+1>=g)break;m[p++>>>0]=192|B>>6,m[p++>>>0]=128|63&B}else if(65535>=B){if(p+2>=g)break;m[p++>>>0]=224|B>>12,m[p++>>>0]=128|B>>6&63,m[p++>>>0]=128|63&B}else{if(p+3>=g)break;m[p++>>>0]=240|B>>18,m[p++>>>0]=128|B>>12&63,m[p++>>>0]=128|B>>6&63,m[p++>>>0]=128|63&B,E++}}m[p>>>0]=0,o=p-v}else o=0;return o},Vr=o=>{for(var p=0,g=0;g<o.length;++g){var m=o.charCodeAt(g);127>=m?p++:2047>=m?p+=2:55296<=m&&57343>=m?(p+=4,++g):p+=3}return p};function qm(o,p){St(o>>>=0,{name:p=bt(p>>>0),Rc(g){var m=(x(),L)[g>>>2>>>0];return m=De(g+4,m,!0),wt(g),m},Yc(g,m){m instanceof ArrayBuffer&&(m=new Uint8Array(m));var v=typeof m=="string";if(!(v||ArrayBuffer.isView(m)&&m.BYTES_PER_ELEMENT==1))throw new cr("Cannot pass non-string to std::string");var E=v?Vr(m):m.length,B=wr(4+E+1),D=B+4;return(x(),L)[B>>>2>>>0]=E,v?Ot(m,D,E+1):(x(),H).set(m,D>>>0),g!==null&&g.push(wt,B),B},Xc:Oi,Zc(g){wt(g)}})}var ms=globalThis.TextDecoder?new TextDecoder("utf-16le"):void 0,Lm=(o,p,g)=>{if(o>>>=1,16<(p=Qa((x(),de),o,p/2,g))-o&&ms)return ms.decode((x(),de).slice(o,p));for(g="";o<p;++o){var m=(x(),de)[o>>>0];g+=String.fromCharCode(m)}return g},Wm=(o,p,g)=>{if(g??(g=2147483647),2>g)return 0;var m=p;g=(g-=2)<2*o.length?g/2:o.length;for(var v=0;v<g;++v){var E=o.charCodeAt(v);(x(),j)[p>>>1>>>0]=E,p+=2}return(x(),j)[p>>>1>>>0]=0,p-m},Vm=o=>2*o.length,Gm=(o,p,g)=>{var m="";o>>>=2;for(var v=0;!(v>=p/4);v++){var E=(x(),L)[o+v>>>0];if(!E&&!g)break;m+=String.fromCodePoint(E)}return m},Hm=(o,p,g)=>{if(p>>>=0,g??(g=2147483647),4>g)return 0;var m=p;g=m+g-4;for(var v=0;v<o.length;++v){var E=o.codePointAt(v);if(65535<E&&v++,(x(),O)[p>>>2>>>0]=E,(p+=4)+4>g)break}return(x(),O)[p>>>2>>>0]=0,p-m},Fm=o=>{for(var p=0,g=0;g<o.length;++g)65535<o.codePointAt(g)&&g++,p+=4;return p};function jm(o,p,g){if(o>>>=0,p>>>=0,g=bt(g>>>=0),p===2)var m=Lm,v=Wm,E=Vm;else m=Gm,v=Hm,E=Fm;St(o,{name:g,Rc:B=>{var D=(x(),L)[B>>>2>>>0];return D=m(B+4,D*p,!0),wt(B),D},Yc:(B,D)=>{if(typeof D!="string")throw new cr(`Cannot pass non-string to C++ string type ${g}`);var G=E(D),Z=wr(4+G+p);return(x(),L)[Z>>>2>>>0]=G/p,v(D,Z+4,G+p),B!==null&&B.push(wt,Z),Z},Xc:Oi,Zc(B){wt(B)}})}function Km(o,p){St(o>>>=0,{Cd:!0,name:p=bt(p>>>0),Rc:()=>{},Yc:()=>{}})}function Zm(o){Li(o>>>0,!i,1,!r,131072,!1),M()}var Gr=o=>{if(!C)try{if(o(),!(0<Fe))try{n?Xr()&&Wi(y):nt(y)}catch(p){p instanceof Ue||p=="unwind"||d(0,p)}}catch(p){p instanceof Ue||p=="unwind"||d(0,p)}},Ym=!Atomics.waitAsync||globalThis.navigator?.userAgent&&91>Number((navigator.userAgent.match(/Chrom(e|ium)\/([0-9]+)\./)||[])[2]);function Bi(o){o>>>=0,Ym||(Atomics.waitAsync((x(),O),o>>>2,o).value.then(Hr),o+=128,Atomics.store((x(),O),o>>>2,1))}var Hr=()=>Gr(()=>{var o=Xr();o&&(Bi(o),Vs())});function Xm(o,p){(o>>>=0)==p>>>0?setTimeout(Hr):n?postMessage({bd:o,Vc:"checkMailbox"}):(o=je[o])&&o.postMessage({Vc:"checkMailbox"})}var Mi=[];function Qm(o,p,g,m,v){for(p>>>=0,v>>>=0,Mi.length=0,g=v>>>3,m=v+m>>>3;g<m;){var E;E=(x(),X)[g++>>>0]?(x(),X)[g++>>>0]:(x(),re)[g++>>>0],Mi.push(E)}return(p?Fi[p]:Vg[o])(...Mi)}var Jm=()=>{Fe=0};function eg(o){o>>>=0,n?postMessage({Vc:"cleanupThread",Qd:o}):z(je[o])}function tg(o){}var Fr=o=>{try{o()}catch(p){xe(p)}};function rg(o){var p=(...g)=>{jr.push(o);try{return o(...g)}finally{C||(jr.pop(),_t&&Bt===1&&jr.length===0&&(Bt=0,Fe+=1,Fr(Bo),typeof Fibers<"u"&&Fibers.de()))}};return bs.set(o,p),p}var Bt=0,_t=null,gs=0,jr=[],Ri=new Map,ys=new Map,bs=new Map,ig=0,Ni=null,ng=[],_s=o=>function(p){if(!C){if(Bt===0){var g=!1,m=!1;p((v=0)=>{if(!C&&(gs=v,g=!0,m)){Bt=2,Fr(()=>Mo(_t)),typeof MainLoop<"u"&&MainLoop.xd&&MainLoop.resume(),v=!1;try{var E=function(){var G=(x(),O)[_t+8>>>2>>>0];return G=ys.get(G),G=bs.get(G),--Fe,G()}()}catch(G){E=G,v=!0}var B=!1;if(!_t){var D=Ni;D&&(Ni=null,(v?D.reject:D.resolve)(E),B=!0)}if(v&&!B)throw E}}),m=!0,g||(Bt=1,_t=function(){var v=wr(65548),E=v+12;if((x(),L)[v>>>2>>>0]=E,(x(),L)[v+4>>>2>>>0]=E+65536,E=jr[0],!Ri.has(E)){var B=ig++;Ri.set(E,B),ys.set(B,E)}return E=Ri.get(E),(x(),O)[v+8>>>2>>>0]=E,v}(),typeof MainLoop<"u"&&MainLoop.xd&&MainLoop.pause(),Fr(()=>Oo(_t)))}else Bt===2?(Bt=0,Fr(Ro),wt(_t),_t=null,ng.forEach(Gr)):xe(`invalid state: ${Bt}`);return gs}}(p=>{o().then(p)});function ag(o){return o>>>=0,_s(async()=>{var p=await Qe(o);return st(p)})}var Di=[],sg=o=>{var p=Di.length;return Di.push(o),p},og=(o,p)=>{for(var g=Array(o),m=0;m<o;++m){var v=m,E=(x(),L)[p+4*m>>>2>>>0],B=Ci[E];if(B===void 0)throw o=`parameter ${m}`,E=Ds(E),p=bt(E),wt(E),new cr(`${o} has unknown type ${p}`);g[v]=B}return g},ug=(o,p,g)=>{var m=[];return o=o(m,g),m.length&&((x(),L)[p>>>2>>>0]=st(m)),o},lg={},Kr=o=>{var p=lg[o];return p===void 0?bt(o):p};function dg(o,p,g){var[m,...v]=og(o,p>>>0);p=m.Yc.bind(m);var E=v.map(G=>G.Xc.bind(G));o--;var B={toValue:Qe};switch(o=E.map((G,Z)=>{var ce=`argFromPtr${Z}`;return B[ce]=G,`${ce}(args${Z?"+"+8*Z:""})`}),g){case 0:var D="toValue(handle)";break;case 2:D="new (toValue(handle))";break;case 3:D="";break;case 1:B.getStringOrSymbol=Kr,D="toValue(handle)[getStringOrSymbol(methodName)]"}return D+=`(${o})`,m.Cd||(B.toReturnWire=p,B.emval_returnValue=ug,D=`return emval_returnValue(toReturnWire, destructorsRef, ${D})`),D=`return function (handle, methodName, destructorsRef, args) {
  ${D}
  }`,g=new Function(Object.keys(B),D)(...Object.values(B)),D=`methodCaller<(${v.map(G=>G.name)}) => ${m.name}>`,sg(Object.defineProperty(g,"name",{value:D}))}function pg(o,p){return p>>>=0,(o=Qe(o>>>0))==Qe(p)}function cg(o){return(o>>>=0)?(o=Kr(o),st(globalThis[o])):st(globalThis)}function hg(o){return o=Kr(o>>>0),st(t[o])}function fg(o,p){return p>>>=0,o=Qe(o>>>0),p=Qe(p),st(o[p])}function mg(o){9<(o>>>=0)&&(Ht[o+1]+=1)}function ws(o,p,g,m,v){return Di[o>>>0](p>>>0,g>>>0,m>>>0,v>>>0)}function gg(o,p,g,m,v){return ws(o>>>0,p>>>0,g>>>0,m>>>0,v>>>0)}function yg(){return st([])}function bg(o){o=Qe(o>>>0);for(var p=Array(o.length),g=0;g<o.length;g++)p[g]=o[g];return st(p)}function _g(o){return st(Kr(o>>>0))}function wg(){return st({})}function $g(o){for(var p=Qe(o>>>=0);p.length;){var g=p.pop();p.pop()(g)}Ai(o)}function vg(o,p,g){p>>>=0,g>>>=0,o=Qe(o>>>0),p=Qe(p),g=Qe(g),o[p]=g}function xg(o,p){o=-9007199254740992>o||9007199254740992<o?NaN:Number(o),p>>>=0,o=new Date(1e3*o),(x(),O)[p>>>2>>>0]=o.getUTCSeconds(),(x(),O)[p+4>>>2>>>0]=o.getUTCMinutes(),(x(),O)[p+8>>>2>>>0]=o.getUTCHours(),(x(),O)[p+12>>>2>>>0]=o.getUTCDate(),(x(),O)[p+16>>>2>>>0]=o.getUTCMonth(),(x(),O)[p+20>>>2>>>0]=o.getUTCFullYear()-1900,(x(),O)[p+24>>>2>>>0]=o.getUTCDay(),o=(o.getTime()-Date.UTC(o.getUTCFullYear(),0,1,0,0,0,0))/864e5|0,(x(),O)[p+28>>>2>>>0]=o}var $s=o=>o%4==0&&(o%100!=0||o%400==0),vs=[0,31,60,91,121,152,182,213,244,274,305,335],xs=[0,31,59,90,120,151,181,212,243,273,304,334];function kg(o,p){o=-9007199254740992>o||9007199254740992<o?NaN:Number(o),p>>>=0,o=new Date(1e3*o),(x(),O)[p>>>2>>>0]=o.getSeconds(),(x(),O)[p+4>>>2>>>0]=o.getMinutes(),(x(),O)[p+8>>>2>>>0]=o.getHours(),(x(),O)[p+12>>>2>>>0]=o.getDate(),(x(),O)[p+16>>>2>>>0]=o.getMonth(),(x(),O)[p+20>>>2>>>0]=o.getFullYear()-1900,(x(),O)[p+24>>>2>>>0]=o.getDay();var g=($s(o.getFullYear())?vs:xs)[o.getMonth()]+o.getDate()-1|0;(x(),O)[p+28>>>2>>>0]=g,(x(),O)[p+36>>>2>>>0]=-60*o.getTimezoneOffset(),g=new Date(o.getFullYear(),6,1).getTimezoneOffset();var m=new Date(o.getFullYear(),0,1).getTimezoneOffset();o=0|(g!=m&&o.getTimezoneOffset()==Math.min(m,g)),(x(),O)[p+32>>>2>>>0]=o}function Sg(o){o>>>=0;var p=new Date((x(),O)[o+20>>>2>>>0]+1900,(x(),O)[o+16>>>2>>>0],(x(),O)[o+12>>>2>>>0],(x(),O)[o+8>>>2>>>0],(x(),O)[o+4>>>2>>>0],(x(),O)[o>>>2>>>0],0),g=(x(),O)[o+32>>>2>>>0],m=p.getTimezoneOffset(),v=new Date(p.getFullYear(),6,1).getTimezoneOffset(),E=new Date(p.getFullYear(),0,1).getTimezoneOffset(),B=Math.min(E,v);return 0>g?(x(),O)[o+32>>>2>>>0]=+(v!=E&&B==m):0<g!=(B==m)&&(v=Math.max(E,v),p.setTime(p.getTime()+6e4*((0<g?B:v)-m))),(x(),O)[o+24>>>2>>>0]=p.getDay(),g=($s(p.getFullYear())?vs:xs)[p.getMonth()]+p.getDate()-1|0,(x(),O)[o+28>>>2>>>0]=g,(x(),O)[o>>>2>>>0]=p.getSeconds(),(x(),O)[o+4>>>2>>>0]=p.getMinutes(),(x(),O)[o+8>>>2>>>0]=p.getHours(),(x(),O)[o+12>>>2>>>0]=p.getDate(),(x(),O)[o+16>>>2>>>0]=p.getMonth(),(x(),O)[o+20>>>2>>>0]=p.getYear(),o=p.getTime(),BigInt(isNaN(o)?-1:o/1e3)}function ks(o,p,g,m,v,E,B){return n?ke(16,1,o,p,g,m,v,E,B):-52}function Ss(o,p,g,m,v,E){if(n)return ke(17,1,o,p,g,m,v,E)}var _r={},Ig=()=>performance.timeOrigin+performance.now();function Is(o,p){if(n)return ke(18,1,o,p);if(_r[o]&&(clearTimeout(_r[o].id),delete _r[o]),!p)return 0;var g=setTimeout(()=>{delete _r[o],Gr(()=>Ws(o,performance.timeOrigin+performance.now()))},p);return _r[o]={id:g,ce:p},0}function Tg(o,p,g,m){o>>>=0,p>>>=0,g>>>=0,m>>>=0;var v=new Date().getFullYear(),E=new Date(v,0,1).getTimezoneOffset();v=new Date(v,6,1).getTimezoneOffset();var B=Math.max(E,v);(x(),L)[o>>>2>>>0]=60*B,(x(),O)[p>>>2>>>0]=+(E!=v),o=(p=D=>{var G=Math.abs(D);return`UTC${0<=D?"-":"+"}${String(Math.floor(G/60)).padStart(2,"0")}${String(G%60).padStart(2,"0")}`})(E),p=p(v),v<E?(Ot(o,g,17),Ot(p,m,17)):(Ot(o,m,17),Ot(p,g,17))}var Eg=()=>Date.now(),zg=1;function Cg(o,p,g){if(g>>>=0,!(0<=o&&3>=o))return 28;if(o===0)o=Date.now();else{if(!zg)return 52;o=performance.timeOrigin+performance.now()}return o=Math.round(1e6*o),(x(),X)[g>>>3>>>0]=BigInt(o),0}var Pi=[],Ts=(o,p)=>{Pi.length=0;for(var g;g=(x(),H)[o++>>>0];){var m=g!=105;p+=(m&=g!=112)&&p%8?4:0,Pi.push(g==112?(x(),L)[p>>>2>>>0]:g==106?(x(),X)[p>>>3>>>0]:g==105?(x(),O)[p>>>2>>>0]:(x(),re)[p>>>3>>>0]),p+=m?8:4}return Pi};function Ag(o,p,g){return o>>>=0,p=Ts(p>>>0,g>>>0),Fi[o](...p)}function Og(o,p,g){return o>>>=0,p=Ts(p>>>0,g>>>0),Fi[o](...p)}var Bg=()=>{};function Mg(o,p){return T(De(o>>>0,p>>>0))}var Rg=()=>{throw Fe+=1,"unwind"};function Ng(){return 4294901760}var Dg=()=>navigator.hardwareConcurrency,Ft={},Zr=o=>{var p;return(p=/\bwasm-function\[\d+\]:(0x[0-9a-f]+)/.exec(o))?+p[1]:(p=/:(\d+):\d+(?:\)|$)/.exec(o))?2147483648|+p[1]:0},Es=o=>{for(var p of o)(o=Zr(p))&&(Ft[o]=p)};function Pg(){var o=Error().stack.toString().split(`
`);return o[0]=="Error"&&o.shift(),Es(o),Ft.kd=Zr(o[3]),Ft.Md=o,Ft.kd}function Yr(o){if(!(o=Ft[o>>>0]))return 0;var p;if(p=/^\s+at .*\.wasm\.(.*) \(.*\)$/.exec(o))o=p[1];else if(p=/^\s+at (.*) \(.*\)$/.exec(o))o=p[1];else{if(!(p=/^(.+?)@/.exec(o)))return 0;o=p[1]}wt(Yr.ld??0),p=Vr(o)+1;var g=wr(p);return g&&Ot(o,g,p),Yr.ld=g,Yr.ld}function Ug(o){o>>>=0;var p=(x(),H).length;if(o<=p||4294901760<o)return!1;for(var g=1;4>=g;g*=2){var m=p*(1+.2/g);m=Math.min(m,o+100663296);e:{m=(Math.min(4294901760,65536*Math.ceil(Math.max(o,m)/65536))-oe.buffer.byteLength+65535)/65536|0;try{oe.grow(m),J();var v=1;break e}catch{}v=void 0}if(v)return!0}return!1}function qg(o,p,g){if(o>>>=0,p>>>=0,Ft.kd==o)var m=Ft.Md;else(m=Error().stack.toString().split(`
`))[0]=="Error"&&m.shift(),Es(m);for(var v=3;m[v]&&Zr(m[v])!=o;)++v;for(o=0;o<g&&m[o+v];++o)(x(),O)[p+4*o>>>2>>>0]=Zr(m[o+v]);return o}var Ui,qi={},zs=()=>{if(!Ui){var o,p={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",LANG:(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",_:"./this.program"};for(o in qi)qi[o]===void 0?delete p[o]:p[o]=qi[o];var g=[];for(o in p)g.push(`${o}=${p[o]}`);Ui=g}return Ui};function Cs(o,p){if(n)return ke(19,1,o,p);o>>>=0,p>>>=0;var g,m=0,v=0;for(g of zs()){var E=p+m;(x(),L)[o+v>>>2>>>0]=E,m+=Ot(g,E,1/0)+1,v+=4}return 0}function As(o,p){if(n)return ke(20,1,o,p);o>>>=0,p>>>=0;var g=zs();for(var m of((x(),L)[o>>>2>>>0]=g.length,o=0,g))o+=Vr(m)+1;return(x(),L)[p>>>2>>>0]=o,0}function Os(o){return n?ke(21,1,o):52}function Bs(o,p,g,m,v){return n?ke(22,1,o,p,g,m,v):52}function Ms(o,p,g,m){return n?ke(23,1,o,p,g,m):52}function Rs(o,p,g,m){return n?ke(24,1,o,p,g,m):70}var Lg=[null,[],[]];function Ns(o,p,g,m){if(n)return ke(25,1,o,p,g,m);p>>>=0,g>>>=0,m>>>=0;for(var v=0,E=0;E<g;E++){var B=(x(),L)[p>>>2>>>0],D=(x(),L)[p+4>>>2>>>0];p+=8;for(var G=0;G<D;G++){var Z=o,ce=(x(),H)[B+G>>>0],_e=Lg[Z];ce===0||ce===10?((Z===1?S:T)(Ja(_e)),_e.length=0):_e.push(ce)}v+=D}return(x(),L)[m>>>2>>>0]=v,0}function Wg(o){return o>>>0}n||function(){for(var o=t.numThreads-1;o--;)F();Ie.push(async()=>{var p=async function(){if(!n)return Promise.all(at.map(W))}();Ne++,await p,--Ne==0&&it&&(p=it,it=null,p())})}(),n||(oe=new WebAssembly.Memory({initial:256,maximum:65536,shared:!0}),J()),t.wasmBinary&&(f=t.wasmBinary),t.stackSave=()=>fe(),t.stackRestore=o=>he(o),t.stackAlloc=o=>Vi(o),t.setValue=function(o,p,g="i8"){switch(g.endsWith("*")&&(g="*"),g){case"i1":case"i8":(x(),K)[o>>>0]=p;break;case"i16":(x(),j)[o>>>1>>>0]=p;break;case"i32":(x(),O)[o>>>2>>>0]=p;break;case"i64":(x(),X)[o>>>3>>>0]=BigInt(p);break;case"float":(x(),ne)[o>>>2>>>0]=p;break;case"double":(x(),re)[o>>>3>>>0]=p;break;case"*":(x(),L)[o>>>2>>>0]=p;break;default:xe(`invalid type for setValue: ${g}`)}},t.getValue=function(o,p="i8"){switch(p.endsWith("*")&&(p="*"),p){case"i1":case"i8":return(x(),K)[o>>>0];case"i16":return(x(),j)[o>>>1>>>0];case"i32":return(x(),O)[o>>>2>>>0];case"i64":return(x(),X)[o>>>3>>>0];case"float":return(x(),ne)[o>>>2>>>0];case"double":return(x(),re)[o>>>3>>>0];case"*":return(x(),L)[o>>>2>>>0];default:xe(`invalid type for getValue: ${p}`)}},t.UTF8ToString=De,t.stringToUTF8=Ot,t.lengthBytesUTF8=Vr;var Ds,Ps,Xr,wt,wr,Li,Us,qs,Ls,Wi,Ws,Vs,me,$r,Gs,he,Vi,fe,Hs,Gi,Fs,js,Ks,Hi,Zs,Ys,Xs,Qs,Js,eo,to,ro,io,no,ao,so,oo,uo,lo,po,co,ho,fo,mo,go,yo,bo,_o,wo,$o,vo,xo,ko,So,Io,To,Eo,zo,Co,Ao,Oo,Bo,Mo,Ro,It,Vg=[xt,dr,Za,es,ts,rs,is,ns,as,ss,os,us,ls,ds,ps,cs,ks,Ss,Is,Cs,As,Os,Bs,Ms,Rs,Ns],Fi={1086876:(o,p,g,m,v)=>{if(t===void 0||!t.ad)return 1;if((o=De(Number(o>>>0))).startsWith("./")&&(o=o.substring(2)),!(o=t.ad.get(o)))return 2;if(p=Number(p>>>0),g=Number(g>>>0),m=Number(m>>>0),p+g>o.byteLength)return 3;try{let E=o.subarray(p,p+g);switch(v){case 0:(x(),H).set(E,m>>>0);break;case 1:t.Td?t.Td(m,E):t.Ld(m,E);break;default:return 4}return 0}catch{return 4}},1087700:(o,p,g)=>{t.wd(o,(x(),H).subarray(p>>>0,p+g>>>0))},1087764:()=>t.Vd(),1087806:o=>{t.vd(o)},1087843:()=>{t.Ed()},1087874:()=>{t.Fd()},1087903:()=>{t.Jd()},1087928:o=>t.Dd(o),1087961:o=>t.Hd(o),1087993:(o,p,g)=>{t.jd(Number(o),Number(p),Number(g),!0)},1088056:(o,p,g)=>{t.jd(Number(o),Number(p),Number(g))},1088113:()=>typeof wasmOffsetConverter<"u",1088170:o=>{t.bc("Abs",o,void 0)},1088221:o=>{t.bc("Neg",o,void 0)},1088272:o=>{t.bc("Floor",o,void 0)},1088325:o=>{t.bc("Ceil",o,void 0)},1088377:o=>{t.bc("Reciprocal",o,void 0)},1088435:o=>{t.bc("Sqrt",o,void 0)},1088487:o=>{t.bc("Exp",o,void 0)},1088538:o=>{t.bc("Erf",o,void 0)},1088589:o=>{t.bc("Sigmoid",o,void 0)},1088644:(o,p,g)=>{t.bc("HardSigmoid",o,{alpha:p,beta:g})},1088723:o=>{t.bc("HardSwish",o,void 0)},1088780:o=>{t.bc("Log",o,void 0)},1088831:o=>{t.bc("Sin",o,void 0)},1088882:o=>{t.bc("Cos",o,void 0)},1088933:o=>{t.bc("Tan",o,void 0)},1088984:o=>{t.bc("Asin",o,void 0)},1089036:o=>{t.bc("Acos",o,void 0)},1089088:o=>{t.bc("Atan",o,void 0)},1089140:o=>{t.bc("Sinh",o,void 0)},1089192:o=>{t.bc("Cosh",o,void 0)},1089244:o=>{t.bc("Asinh",o,void 0)},1089297:o=>{t.bc("Acosh",o,void 0)},1089350:o=>{t.bc("Atanh",o,void 0)},1089403:o=>{t.bc("Tanh",o,void 0)},1089455:o=>{t.bc("Not",o,void 0)},1089506:(o,p,g)=>{t.bc("Clip",o,{min:p,max:g})},1089575:o=>{t.bc("Clip",o,void 0)},1089627:(o,p)=>{t.bc("Elu",o,{alpha:p})},1089685:o=>{t.bc("Gelu",o,void 0)},1089737:o=>{t.bc("Relu",o,void 0)},1089789:(o,p)=>{t.bc("LeakyRelu",o,{alpha:p})},1089853:(o,p)=>{t.bc("ThresholdedRelu",o,{alpha:p})},1089923:(o,p)=>{t.bc("Cast",o,{to:p})},1089981:o=>{t.bc("Add",o,void 0)},1090032:o=>{t.bc("Sub",o,void 0)},1090083:o=>{t.bc("Mul",o,void 0)},1090134:o=>{t.bc("Div",o,void 0)},1090185:o=>{t.bc("Pow",o,void 0)},1090236:o=>{t.bc("Equal",o,void 0)},1090289:o=>{t.bc("Greater",o,void 0)},1090344:o=>{t.bc("GreaterOrEqual",o,void 0)},1090406:o=>{t.bc("Less",o,void 0)},1090458:o=>{t.bc("LessOrEqual",o,void 0)},1090517:(o,p,g,m,v)=>{t.bc("ReduceMean",o,{keepDims:!!p,noopWithEmptyAxes:!!g,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1090692:(o,p,g,m,v)=>{t.bc("ReduceMax",o,{keepDims:!!p,noopWithEmptyAxes:!!g,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1090866:(o,p,g,m,v)=>{t.bc("ReduceMin",o,{keepDims:!!p,noopWithEmptyAxes:!!g,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1091040:(o,p,g,m,v)=>{t.bc("ReduceProd",o,{keepDims:!!p,noopWithEmptyAxes:!!g,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1091215:(o,p,g,m,v)=>{t.bc("ReduceSum",o,{keepDims:!!p,noopWithEmptyAxes:!!g,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1091389:(o,p,g,m,v)=>{t.bc("ReduceL1",o,{keepDims:!!p,noopWithEmptyAxes:!!g,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1091562:(o,p,g,m,v)=>{t.bc("ReduceL2",o,{keepDims:!!p,noopWithEmptyAxes:!!g,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1091735:(o,p,g,m,v)=>{t.bc("ReduceLogSum",o,{keepDims:!!p,noopWithEmptyAxes:!!g,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1091912:(o,p,g,m,v)=>{t.bc("ReduceSumSquare",o,{keepDims:!!p,noopWithEmptyAxes:!!g,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1092092:(o,p,g,m,v)=>{t.bc("ReduceLogSumExp",o,{keepDims:!!p,noopWithEmptyAxes:!!g,axes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1092272:o=>{t.bc("Where",o,void 0)},1092325:(o,p,g)=>{t.bc("Transpose",o,{perm:p?Array.from((x(),O).subarray(Number(p)>>>0,Number(g)>>>0)):[]})},1092449:(o,p,g,m)=>{t.bc("DepthToSpace",o,{blocksize:p,mode:De(g),format:m?"NHWC":"NCHW"})},1092582:(o,p,g,m)=>{t.bc("DepthToSpace",o,{blocksize:p,mode:De(g),format:m?"NHWC":"NCHW"})},1092715:(o,p,g,m)=>{t.bc("DFT",o,{axis:p,inverse:g,onesided:m})},1092807:(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae,Mt)=>{t.bc("ConvTranspose",o,{format:G?"NHWC":"NCHW",autoPad:p,dilations:[g],group:m,kernelShape:[v],pads:[E,B],strides:[D],wIsConst:()=>!!(x(),K)[Z>>>0],outputPadding:ce?Array.from((x(),O).subarray(Number(ce)>>>0,Number(_e)>>>0)):[],outputShape:Ee?Array.from((x(),O).subarray(Number(Ee)>>>0,Number(Ae)>>>0)):[],activation:De(Mt)})},1093240:(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae)=>{t.bc("ConvTranspose",o,{format:D?"NHWC":"NCHW",autoPad:p,dilations:Array.from((x(),O).subarray(Number(g)>>>0,(Number(g)>>>0)+2>>>0)),group:m,kernelShape:Array.from((x(),O).subarray(Number(v)>>>0,(Number(v)>>>0)+2>>>0)),pads:Array.from((x(),O).subarray(Number(E)>>>0,(Number(E)>>>0)+4>>>0)),strides:Array.from((x(),O).subarray(Number(B)>>>0,(Number(B)>>>0)+2>>>0)),wIsConst:()=>!!(x(),K)[G>>>0],outputPadding:Z?Array.from((x(),O).subarray(Number(Z)>>>0,Number(ce)>>>0)):[],outputShape:_e?Array.from((x(),O).subarray(Number(_e)>>>0,Number(Ee)>>>0)):[],activation:De(Ae)})},1093901:(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae,Mt)=>{t.bc("ConvTranspose",o,{format:G?"NHWC":"NCHW",autoPad:p,dilations:[g],group:m,kernelShape:[v],pads:[E,B],strides:[D],wIsConst:()=>!!(x(),K)[Z>>>0],outputPadding:ce?Array.from((x(),O).subarray(Number(ce)>>>0,Number(_e)>>>0)):[],outputShape:Ee?Array.from((x(),O).subarray(Number(Ee)>>>0,Number(Ae)>>>0)):[],activation:De(Mt)})},1094334:(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae)=>{t.bc("ConvTranspose",o,{format:D?"NHWC":"NCHW",autoPad:p,dilations:Array.from((x(),O).subarray(Number(g)>>>0,(Number(g)>>>0)+2>>>0)),group:m,kernelShape:Array.from((x(),O).subarray(Number(v)>>>0,(Number(v)>>>0)+2>>>0)),pads:Array.from((x(),O).subarray(Number(E)>>>0,(Number(E)>>>0)+4>>>0)),strides:Array.from((x(),O).subarray(Number(B)>>>0,(Number(B)>>>0)+2>>>0)),wIsConst:()=>!!(x(),K)[G>>>0],outputPadding:Z?Array.from((x(),O).subarray(Number(Z)>>>0,Number(ce)>>>0)):[],outputShape:_e?Array.from((x(),O).subarray(Number(_e)>>>0,Number(Ee)>>>0)):[],activation:De(Ae)})},1094995:(o,p)=>{t.bc("GlobalAveragePool",o,{format:p?"NHWC":"NCHW"})},1095086:(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae)=>{t.bc("AveragePool",o,{format:Ae?"NHWC":"NCHW",auto_pad:p,ceil_mode:g,count_include_pad:m,storage_order:v,dilations:E?Array.from((x(),O).subarray(Number(E)>>>0,Number(B)>>>0)):[],kernel_shape:D?Array.from((x(),O).subarray(Number(D)>>>0,Number(G)>>>0)):[],pads:Z?Array.from((x(),O).subarray(Number(Z)>>>0,Number(ce)>>>0)):[],strides:_e?Array.from((x(),O).subarray(Number(_e)>>>0,Number(Ee)>>>0)):[]})},1095565:(o,p)=>{t.bc("GlobalAveragePool",o,{format:p?"NHWC":"NCHW"})},1095656:(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae)=>{t.bc("AveragePool",o,{format:Ae?"NHWC":"NCHW",auto_pad:p,ceil_mode:g,count_include_pad:m,storage_order:v,dilations:E?Array.from((x(),O).subarray(Number(E)>>>0,Number(B)>>>0)):[],kernel_shape:D?Array.from((x(),O).subarray(Number(D)>>>0,Number(G)>>>0)):[],pads:Z?Array.from((x(),O).subarray(Number(Z)>>>0,Number(ce)>>>0)):[],strides:_e?Array.from((x(),O).subarray(Number(_e)>>>0,Number(Ee)>>>0)):[]})},1096135:(o,p)=>{t.bc("GlobalMaxPool",o,{format:p?"NHWC":"NCHW"})},1096222:(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae)=>{t.bc("MaxPool",o,{format:Ae?"NHWC":"NCHW",auto_pad:p,ceil_mode:g,count_include_pad:m,storage_order:v,dilations:E?Array.from((x(),O).subarray(Number(E)>>>0,Number(B)>>>0)):[],kernel_shape:D?Array.from((x(),O).subarray(Number(D)>>>0,Number(G)>>>0)):[],pads:Z?Array.from((x(),O).subarray(Number(Z)>>>0,Number(ce)>>>0)):[],strides:_e?Array.from((x(),O).subarray(Number(_e)>>>0,Number(Ee)>>>0)):[]})},1096697:(o,p)=>{t.bc("GlobalMaxPool",o,{format:p?"NHWC":"NCHW"})},1096784:(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae)=>{t.bc("MaxPool",o,{format:Ae?"NHWC":"NCHW",auto_pad:p,ceil_mode:g,count_include_pad:m,storage_order:v,dilations:E?Array.from((x(),O).subarray(Number(E)>>>0,Number(B)>>>0)):[],kernel_shape:D?Array.from((x(),O).subarray(Number(D)>>>0,Number(G)>>>0)):[],pads:Z?Array.from((x(),O).subarray(Number(Z)>>>0,Number(ce)>>>0)):[],strides:_e?Array.from((x(),O).subarray(Number(_e)>>>0,Number(Ee)>>>0)):[]})},1097259:(o,p,g,m,v)=>{t.bc("Gemm",o,{alpha:p,beta:g,transA:m,transB:v})},1097363:o=>{t.bc("MatMul",o,void 0)},1097417:(o,p,g,m)=>{t.bc("ArgMax",o,{keepDims:!!p,selectLastIndex:!!g,axis:m})},1097525:(o,p,g,m)=>{t.bc("ArgMin",o,{keepDims:!!p,selectLastIndex:!!g,axis:m})},1097633:(o,p)=>{t.bc("Softmax",o,{axis:p})},1097696:(o,p)=>{t.bc("Concat",o,{axis:p})},1097756:(o,p,g,m,v)=>{t.bc("Split",o,{axis:p,numOutputs:g,splitSizes:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1097912:o=>{t.bc("Expand",o,void 0)},1097966:(o,p)=>{t.bc("Gather",o,{axis:Number(p)})},1098037:(o,p)=>{t.bc("GatherElements",o,{axis:Number(p)})},1098116:(o,p)=>{t.bc("GatherND",o,{batch_dims:Number(p)})},1098195:(o,p,g,m,v,E,B,D,G,Z,ce)=>{t.bc("Resize",o,{antialias:p,axes:g?Array.from((x(),O).subarray(Number(g)>>>0,Number(m)>>>0)):[],coordinateTransformMode:De(v),cubicCoeffA:E,excludeOutside:B,extrapolationValue:D,keepAspectRatioPolicy:De(G),mode:De(Z),nearestMode:De(ce)})},1098557:(o,p,g,m,v,E,B)=>{t.bc("Slice",o,{starts:p?Array.from((x(),O).subarray(Number(p)>>>0,Number(g)>>>0)):[],ends:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[],axes:E?Array.from((x(),O).subarray(Number(E)>>>0,Number(B)>>>0)):[]})},1098821:o=>{t.bc("Tile",o,void 0)},1098873:(o,p,g)=>{t.bc("InstanceNormalization",o,{epsilon:p,format:g?"NHWC":"NCHW"})},1098987:(o,p,g)=>{t.bc("InstanceNormalization",o,{epsilon:p,format:g?"NHWC":"NCHW"})},1099101:o=>{t.bc("Range",o,void 0)},1099154:(o,p)=>{t.bc("Einsum",o,{equation:De(p)})},1099235:(o,p,g,m,v)=>{t.bc("Pad",o,{mode:p,value:g,pads:m?Array.from((x(),O).subarray(Number(m)>>>0,Number(v)>>>0)):[]})},1099378:(o,p,g,m,v,E)=>{t.bc("BatchNormalization",o,{epsilon:p,momentum:g,spatial:!!v,trainingMode:!!m,format:E?"NHWC":"NCHW"})},1099547:(o,p,g,m,v,E)=>{t.bc("BatchNormalization",o,{epsilon:p,momentum:g,spatial:!!v,trainingMode:!!m,format:E?"NHWC":"NCHW"})},1099716:(o,p,g)=>{t.bc("CumSum",o,{exclusive:Number(p),reverse:Number(g)})},1099813:(o,p,g)=>{t.bc("DequantizeLinear",o,{axis:p,blockSize:g})},1099903:(o,p,g,m,v)=>{t.bc("GridSample",o,{align_corners:p,mode:De(g),padding_mode:De(m),format:v?"NHWC":"NCHW"})},1100073:(o,p,g,m,v)=>{t.bc("GridSample",o,{align_corners:p,mode:De(g),padding_mode:De(m),format:v?"NHWC":"NCHW"})},1100243:(o,p)=>{t.bc("ScatterND",o,{reduction:De(p)})},1100328:(o,p,g,m,v,E,B,D,G)=>{t.bc("Attention",o,{numHeads:p,isUnidirectional:g,maskFilterValue:m,scale:v,doRotary:E,qkvHiddenSizes:B?Array.from((x(),O).subarray(Number(D)>>>0,Number(D)+B>>>0)):[],pastPresentShareBuffer:!!G})},1100600:o=>{t.bc("BiasAdd",o,void 0)},1100655:o=>{t.bc("BiasSplitGelu",o,void 0)},1100716:o=>{t.bc("FastGelu",o,void 0)},1100772:(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae,Mt,ji)=>{t.bc("Conv",o,{format:_e?"NHWC":"NCHW",auto_pad:p,dilations:g?Array.from((x(),O).subarray(Number(g)>>>0,Number(m)>>>0)):[],group:v,kernel_shape:E?Array.from((x(),O).subarray(Number(E)>>>0,Number(B)>>>0)):[],pads:D?Array.from((x(),O).subarray(Number(D)>>>0,Number(G)>>>0)):[],strides:Z?Array.from((x(),O).subarray(Number(Z)>>>0,Number(ce)>>>0)):[],w_is_const:()=>!!(x(),K)[Number(Ee)>>>0],activation:De(Ae),activation_params:Mt?Array.from((x(),ne).subarray(Number(Mt)>>>0,Number(ji)>>>0)):[]})},1101356:o=>{t.bc("Gelu",o,void 0)},1101408:(o,p,g,m,v,E,B,D,G)=>{t.bc("GroupQueryAttention",o,{numHeads:p,kvNumHeads:g,scale:m,softcap:v,doRotary:E,rotaryInterleaved:B,smoothSoftmax:D,localWindowSize:G})},1101625:(o,p,g,m)=>{t.bc("LayerNormalization",o,{axis:p,epsilon:g,simplified:!!m})},1101736:(o,p,g,m)=>{t.bc("LayerNormalization",o,{axis:p,epsilon:g,simplified:!!m})},1101847:(o,p,g,m,v,E)=>{t.bc("MatMulNBits",o,{k:p,n:g,accuracyLevel:m,bits:v,blockSize:E})},1101974:(o,p,g,m,v,E)=>{t.bc("MultiHeadAttention",o,{numHeads:p,isUnidirectional:g,maskFilterValue:m,scale:v,doRotary:E})},1102133:(o,p)=>{t.bc("QuickGelu",o,{alpha:p})},1102197:(o,p,g,m,v)=>{t.bc("RotaryEmbedding",o,{interleaved:!!p,numHeads:g,rotaryEmbeddingDim:m,scale:v})},1102336:(o,p,g)=>{t.bc("SkipLayerNormalization",o,{epsilon:p,simplified:!!g})},1102438:(o,p,g)=>{t.bc("SkipLayerNormalization",o,{epsilon:p,simplified:!!g})},1102540:(o,p,g,m)=>{t.bc("GatherBlockQuantized",o,{gatherAxis:p,quantizeAxis:g,blockSize:m})},1102661:o=>{t.Id(o)},1102695:(o,p)=>t.Kd(Number(o),Number(p),t.$c.Nd,t.$c.errors)};function Gg(o,p,g){return _s(async()=>{await t.Gd(Number(o),Number(p),Number(g))})}function Hg(){return typeof wasmOffsetConverter<"u"}function Fg(o,p,g,m){var v=fe();try{return ro(o,p,g,m)}catch(E){if(he(v),E!==E+0)throw E;me(1,0)}}function jg(o,p,g){var m=fe();try{return Qs(o,p,g)}catch(v){if(he(m),v!==v+0)throw v;me(1,0)}}function Kg(o){var p=fe();try{Zs(o)}catch(g){if(he(p),g!==g+0)throw g;me(1,0)}}function Zg(o,p){var g=fe();try{return Hi(o,p)}catch(m){if(he(g),m!==m+0)throw m;me(1,0)}}function Yg(o,p,g){var m=fe();try{Ks(o,p,g)}catch(v){if(he(m),v!==v+0)throw v;me(1,0)}}function Xg(o,p){var g=fe();try{io(o,p)}catch(m){if(he(g),m!==m+0)throw m;me(1,0)}}function Qg(o,p,g,m,v,E,B){var D=fe();try{return eo(o,p,g,m,v,E,B)}catch(G){if(he(D),G!==G+0)throw G;me(1,0)}}function Jg(o,p,g,m,v,E){var B=fe();try{Ys(o,p,g,m,v,E)}catch(D){if(he(B),D!==D+0)throw D;me(1,0)}}function e0(o,p,g,m){var v=fe();try{to(o,p,g,m)}catch(E){if(he(v),E!==E+0)throw E;me(1,0)}}function t0(o,p,g,m,v){var E=fe();try{Xs(o,p,g,m,v)}catch(B){if(he(E),B!==B+0)throw B;me(1,0)}}function r0(o,p,g,m,v,E,B){var D=fe();try{ao(o,p,g,m,v,E,B)}catch(G){if(he(D),G!==G+0)throw G;me(1,0)}}function i0(o,p,g,m,v,E,B){var D=fe();try{so(o,p,g,m,v,E,B)}catch(G){if(he(D),G!==G+0)throw G;me(1,0)}}function n0(o,p,g,m,v,E,B,D){var G=fe();try{po(o,p,g,m,v,E,B,D)}catch(Z){if(he(G),Z!==Z+0)throw Z;me(1,0)}}function a0(o,p,g,m,v){var E=fe();try{return no(o,p,g,m,v)}catch(B){if(he(E),B!==B+0)throw B;me(1,0)}}function s0(o,p,g){var m=fe();try{return co(o,p,g)}catch(v){if(he(m),v!==v+0)throw v;me(1,0)}}function o0(o,p,g,m,v,E,B,D){var G=fe();try{ho(o,p,g,m,v,E,B,D)}catch(Z){if(he(G),Z!==Z+0)throw Z;me(1,0)}}function u0(o,p,g,m,v,E,B,D,G,Z,ce,_e){var Ee=fe();try{oo(o,p,g,m,v,E,B,D,G,Z,ce,_e)}catch(Ae){if(he(Ee),Ae!==Ae+0)throw Ae;me(1,0)}}function l0(o,p,g){var m=fe();try{return fo(o,p,g)}catch(v){if(he(m),v!==v+0)throw v;return me(1,0),0n}}function d0(o,p,g,m,v,E,B,D,G){var Z=fe();try{Js(o,p,g,m,v,E,B,D,G)}catch(ce){if(he(Z),ce!==ce+0)throw ce;me(1,0)}}function p0(o){var p=fe();try{return mo(o)}catch(g){if(he(p),g!==g+0)throw g;me(1,0)}}function c0(o,p){var g=fe();try{return Ao(o,p)}catch(m){if(he(g),m!==m+0)throw m;return me(1,0),0n}}function h0(o,p,g,m){var v=fe();try{return go(o,p,g,m)}catch(E){if(he(v),E!==E+0)throw E;me(1,0)}}function f0(o){var p=fe();try{return yo(o)}catch(g){if(he(p),g!==g+0)throw g;return me(1,0),0n}}function m0(o,p,g,m){var v=fe();try{return xo(o,p,g,m)}catch(E){if(he(v),E!==E+0)throw E;me(1,0)}}function g0(o,p,g,m,v){var E=fe();try{return ko(o,p,g,m,v)}catch(B){if(he(E),B!==B+0)throw B;me(1,0)}}function y0(o,p,g,m,v,E){var B=fe();try{return So(o,p,g,m,v,E)}catch(D){if(he(B),D!==D+0)throw D;me(1,0)}}function b0(o,p,g,m,v,E){var B=fe();try{return uo(o,p,g,m,v,E)}catch(D){if(he(B),D!==D+0)throw D;me(1,0)}}function _0(o,p,g,m,v,E){var B=fe();try{return Io(o,p,g,m,v,E)}catch(D){if(he(B),D!==D+0)throw D;me(1,0)}}function w0(o,p,g,m,v,E,B,D){var G=fe();try{return lo(o,p,g,m,v,E,B,D)}catch(Z){if(he(G),Z!==Z+0)throw Z;me(1,0)}}function $0(o,p,g,m,v){var E=fe();try{return To(o,p,g,m,v)}catch(B){if(he(E),B!==B+0)throw B;return me(1,0),0n}}function v0(o,p,g,m){var v=fe();try{return Eo(o,p,g,m)}catch(E){if(he(v),E!==E+0)throw E;me(1,0)}}function x0(o,p,g,m){var v=fe();try{return zo(o,p,g,m)}catch(E){if(he(v),E!==E+0)throw E;me(1,0)}}function k0(o,p,g,m,v,E,B,D,G,Z,ce,_e){var Ee=fe();try{return Co(o,p,g,m,v,E,B,D,G,Z,ce,_e)}catch(Ae){if(he(Ee),Ae!==Ae+0)throw Ae;me(1,0)}}function S0(o,p,g,m,v,E,B,D,G,Z,ce){var _e=fe();try{$o(o,p,g,m,v,E,B,D,G,Z,ce)}catch(Ee){if(he(_e),Ee!==Ee+0)throw Ee;me(1,0)}}function I0(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae,Mt,ji){var C0=fe();try{vo(o,p,g,m,v,E,B,D,G,Z,ce,_e,Ee,Ae,Mt,ji)}catch(Ki){if(he(C0),Ki!==Ki+0)throw Ki;me(1,0)}}function T0(o,p,g){var m=fe();try{return bo(o,p,g)}catch(v){if(he(m),v!==v+0)throw v;me(1,0)}}function E0(o,p,g){var m=fe();try{return _o(o,p,g)}catch(v){if(he(m),v!==v+0)throw v;me(1,0)}}function z0(o,p,g,m){var v=fe();try{wo(o,p,g,m)}catch(E){if(he(v),E!==E+0)throw E;me(1,0)}}function Qr(){if(0<Ne)it=Qr;else if(n)_?.(t),Y();else{for(var o=Ie;0<o.length;)o.shift()(t);0<Ne?it=Qr:(t.calledRun=!0,C||(Y(),_?.(t)))}}return n||(It=await Be(),Qr()),t.PTR_SIZE=4,ie?t:new Promise((o,p)=>{_=o,k=p})}var ht,_a,$y,vy,xy,ky,q,br,Sy,Ur,kr,Nt,nr,Zo,Rp,Np,Iy,Dp,Ty,rn,Ve,Pp,Oe,Ey,Up,qp,zy,ai,Lp,Wp,Vp,Gp,Hp,Cy,tr,Rr,nn,Fp,Ay,jp,Kp,Oy,Ye,wa,ft,Zp,qr,an,mt,tt,Lt,Wt,Yp,Xp,By,$a,My,Ry,Ny,Dy,Py,Jp,rt,va,ec,sn,on,tc,Uy,rc,ic,Xo,qy,un,na,Qo,Ze,nc,si,Jo,eu,ln,tu,dn,ac,pn,sc,xa,cn,oi,Sr,hn,ru,iu,nu,ka,Ce,ur,ct,$i,ve,Sa,oc,Ly,au,su,ou,Yt,uu,uc,Wy,rr,zt,ir,Ei,vi,Ia,Ta,aa,ae,Ea,lc,lu,du,pu,cu,za,hu,be,Ct,fu,gr,R,xi,dc,pc,cc,ue,Ca,hc,fn,mu,mn,gu,gn,yu,yn,bn,_n,bu,fc,Vy,Ir,_u,mc,Gy,Aa,wn,ui,li,wu,$u,$n,sa,vu,gc,Hy,xu,$e,Re,yr,di,We,Le,te,Me,oa,mr,Vt,ee,Tr,N,Q,yc,Oa,ku,bc,le,Su,vn,Iu,Tu,Eu,zu,Xe,_c,wc,Gt,Cu,Au,Ou,Bu,Mu,Ru,Nu,Du,Pu,Uu,ot,$c,vc,xc,kc,Sc,Ic,Tc,Ec,zc,Cc,Fy,ut,qu,ki,ua,lt,Lu,Wu,Vu,Gu,Hu,Fu,ju,Ku,Zu,Yu,dt,Ac,Oc,Bc,Mc,Rc,Nc,Dc,Pc,Uc,qc,Ba,xn,Lc,Wc,la,jy,Xu,pi,Qu,Ju,el,Lr,tl,Vc,Ma,rl,il,nl,Gc,Ky,al,sl,Hc,Zy,ol,we,Fc,jc,Kc,Zc,Yc,Xc,Qc,Jc,eh,ul,th,rh,ih,nh,Nr,ah,wi,sh,oh,uh,lh,dh,ph,ch,hh,fh,mh,gh,yh,bh,_h,wh,$h,vh,kn,xh,da,pa,kh,Sh,Ih,ll,dl,Th,Ra,pl,cl,Eh,Yy,hl,fl,pt,zh,Ch,Ah,Oh,Bh,Mh,Rh,Nh,Dh,Ph,Xy,ml,gl,yl,bl,Uh,qh,Qy,ar,sr,or,Na,lr,Ge,Lh,Da,Wh,Jy,Pr,Pa,Ua,_l,wl,ca,Sn,$l,ha,vl,Si,qa,xl,Vh,eb,kl,In,Er,Sl,Tn,Il,Gh,Hh,tb,Fh,jh,rb,Tl,ci,El,hi,fa,En,zl,Cl,ma,ib,Kh,nb,Al,Ol,Bl,zn,Zh,Ml,Cn,Rl,Yh,ab,Nl,Xh,Qh,sb,Dl,Pl,Ul,Jh,ef,ob,Tt,zr,fi,An,Dt,ql,Ll,Wl,On,Bn,Mn,Vl,Gl,Rn,Hl,tf,rf,ub,mi,Cr,Nn,Fl,jl,Kl,Zl,Dn,Yl,nf,af,lb,Xl,Pn,Ql,Jl,sf,db,ed,of,pb,td,rd,uf,lf,cb,id,df,pf,hb,nd,ad,cf,hf,fb,sd,od,ff,mf,mb,ud,ld,gf,yf,gb,vt,Et,Xt,Qt,dd,pd,cd,hd,fd,md,gd,yd,bf,_f,yb,He,bd,wf,Un,_d,Dr,$f,vf,wd,$d,vd,xd,ga,xf,kf,Sf,kd,Ii,If,Tf,Sd,Id,qn,Td,Ef,bb,Ln,Ed,zd,zf,_b,Cd,Ad,Cf,wb,Od,Af,$b,Bd,Md,Rd,Of,Bf,vb,Nd,Dd,Pd,Ud,qd,Ld,Wd,Vd,Mf,xb,Ar,Wn,Vn,Gn,Hn,Gd,Hd,Fn,jn,Rf,Nf,Kn,Df,Pf,Zn,Uf,qf,Lf,Wf,kb,Fd,jd,Vf,Gf,Sb,Kd,Zd,Hf,Ib,Yd,Xd,Ff,jf,Tb,Qd,Jd,ep,Yn,tp,rp,ip,np,ap,sp,op,up,Xn,lp,dp,pp,cp,hp,Kf,Zf,Eb,fp,mp,Yf,zb,gp,Or,yp,Qn,bp,_p,Xf,Qf,Cb,wp,$p,Jf,em,Ab,Jn,vp,xp,kp,tm,Ob,Sp,Ip,rm,Bb,im,Mb,nm,Rb,am,Tp,Ep,zp,sm,Nb,om,gi,Cp,um,Db,Ap,La,Wa,Pt,Op,ea,Ti,Va,Ga,ta,Ha,Fa,ja,dm,Ut,et,fr,Br,Mr,yi,ra,bi,Jt,er,Bp,pm,cm,hm,fm,mm,gm,ym,bm,ia,Mp,_m,Pb,wm,ya,ba,$m,Ub,qb,Lb,vm=Do(()=>{ht={};_a=Object.defineProperty,$y=Object.getOwnPropertyDescriptor,vy=Object.getOwnPropertyNames,xy=Object.prototype.hasOwnProperty,ky=(e=>typeof jt<"u"?jt:typeof Proxy<"u"?new Proxy(e,{get:(t,r)=>(typeof jt<"u"?jt:t)[r]}):e)(function(e){if(typeof jt<"u")return jt.apply(this,arguments);throw Error('Dynamic require of "'+e+'" is not supported')}),q=(e,t,r)=>()=>{if(r)throw r[0];try{return e&&(t=e(e=0)),t}catch(i){throw r=[i],i}},br=(e,t)=>{for(var r in t)_a(e,r,{get:t[r],enumerable:!0})},Sy=(e,t,r,i)=>{if(t&&typeof t=="object"||typeof t=="function")for(let n of vy(t))!xy.call(e,n)&&n!==r&&_a(e,n,{get:()=>t[n],enumerable:!(i=$y(t,n))||i.enumerable});return e},Ur=e=>Sy(_a({},"__esModule",{value:!0}),e),Np=q(()=>{"use strict";kr=new Map,Nt=[],nr=(e,t,r)=>{if(t&&typeof t.init=="function"&&typeof t.createInferenceSessionHandler=="function"){let i=kr.get(e);if(i===void 0)kr.set(e,{backend:t,priority:r});else{if(i.priority>r)return;if(i.priority===r&&i.backend!==t)throw new Error(`cannot register backend "${e}" using priority ${r}`)}if(r>=0){let n=Nt.indexOf(e);n!==-1&&Nt.splice(n,1);for(let s=0;s<Nt.length;s++)if(kr.get(Nt[s]).priority<=r){Nt.splice(s,0,e);return}Nt.push(e)}return}throw new TypeError("not a valid backend")},Zo=async e=>{let t=kr.get(e);if(!t)return"backend not found.";if(t.initialized)return t.backend;if(t.aborted)return t.error;{let r=!!t.initPromise;try{return r||(t.initPromise=t.backend.init(e)),await t.initPromise,t.initialized=!0,t.backend}catch(i){return r||(t.error=`${i}`,t.aborted=!0),t.error}finally{delete t.initPromise}}},Rp=async e=>{let t=e.executionProviders||[],r=t.map(l=>typeof l=="string"?l:l.name),i=r.length===0?Nt:r,n,s=[],a=new Set;for(let l of i){let d=await Zo(l);typeof d=="string"?s.push({name:l,err:d}):(n||(n=d),n===d&&a.add(l))}if(!n)throw new Error(`no available backend found. ERR: ${s.map(l=>`[${l.name}] ${l.err}`).join(", ")}`);for(let{name:l,err:d}of s)r.includes(l)&&console.warn(`removing requested execution provider "${l}" from session options because it is not available: ${d}`);let u=t.filter(l=>a.has(typeof l=="string"?l:l.name));return[n,new Proxy(e,{get:(l,d)=>d==="executionProviders"?u:Reflect.get(l,d)})]}}),Iy=q(()=>{"use strict";Np()}),Ty=q(()=>{"use strict";Dp="1.30.0"}),Pp=q(()=>{"use strict";Ty(),rn="warning",Ve={wasm:{},webgl:{},webgpu:{},versions:{common:Dp},set logLevel(e){if(e!==void 0){if(typeof e!="string"||["verbose","info","warning","error","fatal"].indexOf(e)===-1)throw new Error(`Unsupported logging level: ${e}`);rn=e}},get logLevel(){return rn}},Object.defineProperty(Ve,"logLevel",{enumerable:!0})}),Ey=q(()=>{"use strict";Pp(),Oe=Ve}),zy=q(()=>{"use strict";Up=(e,t)=>{let r=typeof document<"u"?document.createElement("canvas"):new OffscreenCanvas(1,1);r.width=e.dims[3],r.height=e.dims[2];let i=r.getContext("2d");if(i!=null){let n,s;t?.tensorLayout!==void 0&&t.tensorLayout==="NHWC"?(n=e.dims[2],s=e.dims[3]):(n=e.dims[3],s=e.dims[2]);let a=t?.format!==void 0?t.format:"RGB",u=t?.norm,l,d;u===void 0||u.mean===void 0?l=[255,255,255,255]:typeof u.mean=="number"?l=[u.mean,u.mean,u.mean,u.mean]:(l=[u.mean[0],u.mean[1],u.mean[2],0],u.mean[3]!==void 0&&(l[3]=u.mean[3])),u===void 0||u.bias===void 0?d=[0,0,0,0]:typeof u.bias=="number"?d=[u.bias,u.bias,u.bias,u.bias]:(d=[u.bias[0],u.bias[1],u.bias[2],0],u.bias[3]!==void 0&&(d[3]=u.bias[3]));let h=s*n,c=0,f=h,b=h*2,y=-1;a==="RGBA"?(c=0,f=h,b=h*2,y=h*3):a==="RGB"?(c=0,f=h,b=h*2):a==="RBG"&&(c=0,b=h,f=h*2);for(let _=0;_<s;_++)for(let k=0;k<n;k++){let $=(e.data[c++]-d[0])*l[0],w=(e.data[f++]-d[1])*l[1],I=(e.data[b++]-d[2])*l[2],S=y===-1?255:(e.data[y++]-d[3])*l[3];i.fillStyle="rgba("+$+","+w+","+I+","+S+")",i.fillRect(k,_,1,1)}if("toDataURL"in r)return r.toDataURL();throw new Error("toDataURL is not supported")}else throw new Error("Can not access image data")},qp=(e,t)=>{let r=typeof document<"u"?document.createElement("canvas").getContext("2d"):new OffscreenCanvas(1,1).getContext("2d"),i;if(r!=null){let n,s,a;t?.tensorLayout!==void 0&&t.tensorLayout==="NHWC"?(n=e.dims[2],s=e.dims[1],a=e.dims[3]):(n=e.dims[3],s=e.dims[2],a=e.dims[1]);let u=t!==void 0&&t.format!==void 0?t.format:"RGB",l=t?.norm,d,h;l===void 0||l.mean===void 0?d=[255,255,255,255]:typeof l.mean=="number"?d=[l.mean,l.mean,l.mean,l.mean]:(d=[l.mean[0],l.mean[1],l.mean[2],255],l.mean[3]!==void 0&&(d[3]=l.mean[3])),l===void 0||l.bias===void 0?h=[0,0,0,0]:typeof l.bias=="number"?h=[l.bias,l.bias,l.bias,l.bias]:(h=[l.bias[0],l.bias[1],l.bias[2],0],l.bias[3]!==void 0&&(h[3]=l.bias[3]));let c=s*n;if(t!==void 0&&(t.format!==void 0&&a===4&&t.format!=="RGBA"||a===3&&t.format!=="RGB"&&t.format!=="BGR"))throw new Error("Tensor format doesn't match input tensor dims");let f=4,b=0,y=1,_=2,k=3,$=0,w=c,I=c*2,S=-1;u==="RGBA"?($=0,w=c,I=c*2,S=c*3):u==="RGB"?($=0,w=c,I=c*2):u==="RBG"&&($=0,I=c,w=c*2),i=r.createImageData(n,s);for(let T=0;T<s*n;b+=f,y+=f,_+=f,k+=f,T++)i.data[b]=(e.data[$++]-h[0])*d[0],i.data[y]=(e.data[w++]-h[1])*d[1],i.data[_]=(e.data[I++]-h[2])*d[2],i.data[k]=S===-1?255:(e.data[S++]-h[3])*d[3]}else throw new Error("Can not access image data");return i}}),Cy=q(()=>{"use strict";wa(),ai=(e,t)=>{if(e===void 0)throw new Error("Image buffer must be defined");if(t.height===void 0||t.width===void 0)throw new Error("Image height and width must be defined");if(t.tensorLayout==="NHWC")throw new Error("NHWC Tensor layout is not supported yet");let{height:r,width:i}=t,n=t.norm??{mean:255,bias:0},s,a;typeof n.mean=="number"?s=[n.mean,n.mean,n.mean,n.mean]:s=[n.mean[0],n.mean[1],n.mean[2],n.mean[3]??255],typeof n.bias=="number"?a=[n.bias,n.bias,n.bias,n.bias]:a=[n.bias[0],n.bias[1],n.bias[2],n.bias[3]??0];let u=t.format!==void 0?t.format:"RGBA",l=t.tensorFormat!==void 0&&t.tensorFormat!==void 0?t.tensorFormat:"RGB",d=r*i,h=l==="RGBA"?new Float32Array(d*4):new Float32Array(d*3),c=4,f=0,b=1,y=2,_=3,k=0,$=d,w=d*2,I=-1;u==="RGB"&&(c=3,f=0,b=1,y=2,_=-1),l==="RGBA"?I=d*3:l==="RBG"?(k=0,w=d,$=d*2):l==="BGR"&&(w=0,$=d,k=d*2);for(let S=0;S<d;S++,f+=c,y+=c,b+=c,_+=c)h[k++]=(e[f]+a[0])/s[0],h[$++]=(e[b]+a[1])/s[1],h[w++]=(e[y]+a[2])/s[2],I!==-1&&_!==-1&&(h[I++]=(e[_]+a[3])/s[3]);return l==="RGBA"?new Ye("float32",h,[1,4,r,i]):new Ye("float32",h,[1,3,r,i])},Lp=async(e,t)=>{let r=typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement,i=typeof ImageData<"u"&&e instanceof ImageData,n=typeof ImageBitmap<"u"&&e instanceof ImageBitmap,s=typeof e=="string",a,u=t??{},l=()=>{if(typeof document<"u")return document.createElement("canvas");if(typeof OffscreenCanvas<"u")return new OffscreenCanvas(1,1);throw new Error("Canvas is not supported")},d=h=>typeof HTMLCanvasElement<"u"&&h instanceof HTMLCanvasElement||h instanceof OffscreenCanvas?h.getContext("2d"):null;if(r){let h=l();h.width=e.width,h.height=e.height;let c=d(h);if(c!=null){let f=e.height,b=e.width;if(t!==void 0&&t.resizedHeight!==void 0&&t.resizedWidth!==void 0&&(f=t.resizedHeight,b=t.resizedWidth),t!==void 0){if(u=t,t.tensorFormat!==void 0)throw new Error("Image input config format must be RGBA for HTMLImageElement");u.tensorFormat="RGBA",u.height=f,u.width=b}else u.tensorFormat="RGBA",u.height=f,u.width=b;c.drawImage(e,0,0),a=c.getImageData(0,0,b,f).data}else throw new Error("Can not access image data")}else if(i){let h,c;if(t!==void 0&&t.resizedWidth!==void 0&&t.resizedHeight!==void 0?(h=t.resizedHeight,c=t.resizedWidth):(h=e.height,c=e.width),t!==void 0&&(u=t),u.format="RGBA",u.height=h,u.width=c,t!==void 0){let f=l();f.width=c,f.height=h;let b=d(f);if(b!=null)b.putImageData(e,0,0),a=b.getImageData(0,0,c,h).data;else throw new Error("Can not access image data")}else a=e.data}else if(n){if(t===void 0)throw new Error("Please provide image config with format for Imagebitmap");let h=l();h.width=e.width,h.height=e.height;let c=d(h);if(c!=null){let f=e.height,b=e.width;return c.drawImage(e,0,0,b,f),a=c.getImageData(0,0,b,f).data,u.height=f,u.width=b,ai(a,u)}else throw new Error("Can not access image data")}else{if(s)return new Promise((h,c)=>{let f=l(),b=d(f);if(!e||!b)return c();let y=new Image;y.crossOrigin="Anonymous",y.src=e,y.onload=()=>{f.width=y.width,f.height=y.height,b.drawImage(y,0,0,f.width,f.height);let _=b.getImageData(0,0,f.width,f.height);u.height=f.height,u.width=f.width,h(ai(_.data,u))}});throw new Error("Input data provided is not supported - aborted tensor creation")}if(a!==void 0)return ai(a,u);throw new Error("Input data provided is not supported - aborted tensor creation")},Wp=(e,t)=>{let{width:r,height:i,download:n,dispose:s}=t,a=[1,i,r,4];return new Ye({location:"texture",type:"float32",texture:e,dims:a,download:n,dispose:s})},Vp=(e,t)=>{let{dataType:r,dims:i,download:n,dispose:s}=t;return new Ye({location:"gpu-buffer",type:r??"float32",gpuBuffer:e,dims:i,download:n,dispose:s})},Gp=(e,t)=>{let{dataType:r,dims:i,download:n,dispose:s}=t;return new Ye({location:"ml-tensor",type:r??"float32",mlTensor:e,dims:i,download:n,dispose:s})},Hp=(e,t,r)=>new Ye({location:"cpu-pinned",type:e,data:t,dims:r??[t.length]})}),Ay=q(()=>{"use strict";tr=new Map([["float32",Float32Array],["uint8",Uint8Array],["int8",Int8Array],["uint16",Uint16Array],["int16",Int16Array],["int32",Int32Array],["bool",Uint8Array],["float64",Float64Array],["uint32",Uint32Array],["int4",Uint8Array],["uint4",Uint8Array]]),Rr=new Map([[Float32Array,"float32"],[Uint8Array,"uint8"],[Int8Array,"int8"],[Uint16Array,"uint16"],[Int16Array,"int16"],[Int32Array,"int32"],[Float64Array,"float64"],[Uint32Array,"uint32"]]),nn=!1,Fp=()=>{if(!nn){nn=!0;let e=typeof BigInt64Array<"u"&&BigInt64Array.from,t=typeof BigUint64Array<"u"&&BigUint64Array.from,r=globalThis.Float16Array,i=typeof r<"u"&&r.from;e&&(tr.set("int64",BigInt64Array),Rr.set(BigInt64Array,"int64")),t&&(tr.set("uint64",BigUint64Array),Rr.set(BigUint64Array,"uint64")),i?(tr.set("float16",r),Rr.set(r,"float16")):tr.set("float16",Uint16Array)}}}),Oy=q(()=>{"use strict";wa(),jp=e=>{let t=1;for(let r=0;r<e.length;r++){let i=e[r];if(typeof i!="number"||!Number.isSafeInteger(i))throw new TypeError(`dims[${r}] must be an integer, got: ${i}`);if(i<0)throw new RangeError(`dims[${r}] must be a non-negative integer, got: ${i}`);t*=i}return t},Kp=(e,t)=>{switch(e.location){case"cpu":return new Ye(e.type,e.data,t);case"cpu-pinned":return new Ye({location:"cpu-pinned",data:e.data,type:e.type,dims:t});case"texture":return new Ye({location:"texture",texture:e.texture,type:e.type,dims:t});case"gpu-buffer":return new Ye({location:"gpu-buffer",gpuBuffer:e.gpuBuffer,type:e.type,dims:t});case"ml-tensor":return new Ye({location:"ml-tensor",mlTensor:e.mlTensor,type:e.type,dims:t});default:throw new Error(`tensorReshape: tensor location ${e.location} is not supported`)}}}),wa=q(()=>{"use strict";zy(),Cy(),Ay(),Oy(),Ye=class{constructor(e,t,r){Fp();let i,n;if(typeof e=="object"&&"location"in e)switch(this.dataLocation=e.location,i=e.type,n=e.dims,e.location){case"cpu-pinned":{let a=tr.get(i);if(!a)throw new TypeError(`unsupported type "${i}" to create tensor from pinned buffer`);if(!(e.data instanceof a))throw new TypeError(`buffer should be of type ${a.name}`);this.cpuData=e.data;break}case"texture":{if(i!=="float32")throw new TypeError(`unsupported type "${i}" to create tensor from texture`);this.gpuTextureData=e.texture,this.downloader=e.download,this.disposer=e.dispose;break}case"gpu-buffer":{if(i!=="float32"&&i!=="float16"&&i!=="int32"&&i!=="int64"&&i!=="uint32"&&i!=="uint8"&&i!=="bool"&&i!=="uint4"&&i!=="int4")throw new TypeError(`unsupported type "${i}" to create tensor from gpu buffer`);this.gpuBufferData=e.gpuBuffer,this.downloader=e.download,this.disposer=e.dispose;break}case"ml-tensor":{if(i!=="float32"&&i!=="float16"&&i!=="int32"&&i!=="int64"&&i!=="uint32"&&i!=="uint64"&&i!=="int8"&&i!=="uint8"&&i!=="bool"&&i!=="uint4"&&i!=="int4")throw new TypeError(`unsupported type "${i}" to create tensor from MLTensor`);this.mlTensorData=e.mlTensor,this.downloader=e.download,this.disposer=e.dispose;break}default:throw new Error(`Tensor constructor: unsupported location '${this.dataLocation}'`)}else{let a,u;if(typeof e=="string")if(i=e,u=r,e==="string"){if(!Array.isArray(t))throw new TypeError("A string tensor's data must be a string array.");a=t}else{let l=tr.get(e);if(l===void 0)throw new TypeError(`Unsupported tensor type: ${e}.`);if(Array.isArray(t)){if(e==="float16"&&l===Uint16Array||e==="uint4"||e==="int4")throw new TypeError(`Creating a ${e} tensor from number array is not supported. Please use ${l.name} as data.`);e==="uint64"||e==="int64"?a=l.from(t,BigInt):a=l.from(t)}else if(t instanceof l)a=t;else if(t instanceof Uint8ClampedArray)if(e==="uint8")a=Uint8Array.from(t);else throw new TypeError("A Uint8ClampedArray tensor's data must be type of uint8");else if(e==="float16"&&t instanceof Uint16Array&&l!==Uint16Array)a=new globalThis.Float16Array(t.buffer,t.byteOffset,t.length);else throw new TypeError(`A ${i} tensor's data must be type of ${l}`)}else if(u=t,Array.isArray(e)){if(e.length===0)throw new TypeError("Tensor type cannot be inferred from an empty array.");let l=typeof e[0];if(l==="string")i="string",a=e;else if(l==="boolean")i="bool",a=Uint8Array.from(e);else throw new TypeError(`Invalid element type of data array: ${l}.`)}else if(e instanceof Uint8ClampedArray)i="uint8",a=Uint8Array.from(e);else{let l=Rr.get(e.constructor);if(l===void 0)throw new TypeError(`Unsupported type for tensor data: ${e.constructor}.`);i=l,a=e}if(u===void 0)u=[a.length];else if(!Array.isArray(u))throw new TypeError("A tensor's dims must be a number array");n=u,this.cpuData=a,this.dataLocation="cpu"}let s=jp(n);if(this.cpuData&&s!==this.cpuData.length&&!((i==="uint4"||i==="int4")&&Math.ceil(s/2)===this.cpuData.length))throw new Error(`Tensor's size(${s}) does not match data length(${this.cpuData.length}).`);this.type=i,this.dims=n,this.size=s}static async fromImage(e,t){return Lp(e,t)}static fromTexture(e,t){return Wp(e,t)}static fromGpuBuffer(e,t){return Vp(e,t)}static fromMLTensor(e,t){return Gp(e,t)}static fromPinnedBuffer(e,t,r){return Hp(e,t,r)}toDataURL(e){return Up(this,e)}toImageData(e){return qp(this,e)}get data(){if(this.ensureValid(),!this.cpuData)throw new Error("The data is not on CPU. Use `getData()` to download GPU data to CPU, or use `texture` or `gpuBuffer` property to access the GPU data directly.");return this.cpuData}get location(){return this.dataLocation}get texture(){if(this.ensureValid(),!this.gpuTextureData)throw new Error("The data is not stored as a WebGL texture.");return this.gpuTextureData}get gpuBuffer(){if(this.ensureValid(),!this.gpuBufferData)throw new Error("The data is not stored as a WebGPU buffer.");return this.gpuBufferData}get mlTensor(){if(this.ensureValid(),!this.mlTensorData)throw new Error("The data is not stored as a WebNN MLTensor.");return this.mlTensorData}async getData(e){switch(this.ensureValid(),this.dataLocation){case"cpu":case"cpu-pinned":return this.data;case"texture":case"gpu-buffer":case"ml-tensor":{if(!this.downloader)throw new Error("The current tensor is not created with a specified data downloader.");if(this.isDownloading)throw new Error("The current tensor is being downloaded.");try{this.isDownloading=!0;let t=await this.downloader();return this.downloader=void 0,this.dataLocation="cpu",this.cpuData=t,e&&this.disposer&&(this.disposer(),this.disposer=void 0),t}finally{this.isDownloading=!1}}default:throw new Error(`cannot get data from location: ${this.dataLocation}`)}}dispose(){if(this.isDownloading)throw new Error("The current tensor is being downloaded.");this.disposer&&(this.disposer(),this.disposer=void 0),this.cpuData=void 0,this.gpuTextureData=void 0,this.gpuBufferData=void 0,this.mlTensorData=void 0,this.downloader=void 0,this.isDownloading=void 0,this.dataLocation="none"}ensureValid(){if(this.dataLocation==="none")throw new Error("The tensor is disposed.")}reshape(e){if(this.ensureValid(),this.downloader||this.disposer)throw new Error("Cannot reshape a tensor that owns GPU resource.");return Kp(this,e)}}}),Zp=q(()=>{"use strict";wa(),ft=Ye}),Yp=q(()=>{"use strict";Pp(),qr=(e,t)=>{(typeof Ve.trace>"u"?!Ve.wasm.trace:!Ve.trace)||console.timeStamp(`${e}::ORT::${t}`)},an=(e,t)=>{let r=new Error().stack?.split(/\r\n|\r|\n/g)||[],i=!1;for(let n=0;n<r.length;n++){if(i&&!r[n].includes("TRACE_FUNC")){let s=`FUNC_${e}::${r[n].trim().split(" ")[1]}`;t&&(s+=`::${t}`),qr("CPU",s);return}r[n].includes("TRACE_FUNC")&&(i=!0)}},mt=e=>{(typeof Ve.trace>"u"?!Ve.wasm.trace:!Ve.trace)||an("BEGIN",e)},tt=e=>{(typeof Ve.trace>"u"?!Ve.wasm.trace:!Ve.trace)||an("END",e)},Lt=e=>{(typeof Ve.trace>"u"?!Ve.wasm.trace:!Ve.trace)||console.time(`ORT::${e}`)},Wt=e=>{(typeof Ve.trace>"u"?!Ve.wasm.trace:!Ve.trace)||console.timeEnd(`ORT::${e}`)}}),By=q(()=>{"use strict";Np(),Zp(),Yp(),Xp=class Qp{constructor(t){this.handler=t}async run(t,r,i){mt(),Lt("InferenceSession.run");let n={},s={};if(typeof t!="object"||t===null||t instanceof ft||Array.isArray(t))throw new TypeError("'feeds' must be an object that use input names as keys and OnnxValue as corresponding values.");let a=!0;if(typeof r=="object"){if(r===null)throw new TypeError("Unexpected argument[1]: cannot be null.");if(r instanceof ft)throw new TypeError("'fetches' cannot be a Tensor");if(Array.isArray(r)){if(r.length===0)throw new TypeError("'fetches' cannot be an empty array.");a=!1;for(let d of r){if(typeof d!="string")throw new TypeError("'fetches' must be a string array or an object.");if(this.outputNames.indexOf(d)===-1)throw new RangeError(`'fetches' contains invalid output name: ${d}.`);n[d]=null}if(typeof i=="object"&&i!==null)s=i;else if(typeof i<"u")throw new TypeError("'options' must be an object.")}else{let d=!1,h=Object.getOwnPropertyNames(r);for(let c of this.outputNames)if(h.indexOf(c)!==-1){let f=r[c];(f===null||f instanceof ft)&&(d=!0,a=!1,n[c]=f)}if(d){if(typeof i=="object"&&i!==null)s=i;else if(typeof i<"u")throw new TypeError("'options' must be an object.")}else s=r}}else if(typeof r<"u")throw new TypeError("Unexpected argument[1]: must be 'fetches' or 'options'.");for(let d of this.inputNames)if(typeof t[d]>"u")throw new Error(`input '${d}' is missing in 'feeds'.`);if(a)for(let d of this.outputNames)n[d]=null;let u=await this.handler.run(t,n,s),l={};for(let d in u)if(Object.hasOwnProperty.call(u,d)){let h=u[d];h instanceof ft?l[d]=h:l[d]=new ft(h.type,h.data,h.dims)}return Wt("InferenceSession.run"),tt(),l}async release(){return this.handler.dispose()}static async create(t,r,i,n){mt(),Lt("InferenceSession.create");let s,a={};if(typeof t=="string"){if(s=t,typeof r=="object"&&r!==null)a=r;else if(typeof r<"u")throw new TypeError("'options' must be an object.")}else if(t instanceof Uint8Array){if(s=t,typeof r=="object"&&r!==null)a=r;else if(typeof r<"u")throw new TypeError("'options' must be an object.")}else if(t instanceof ArrayBuffer||typeof SharedArrayBuffer<"u"&&t instanceof SharedArrayBuffer){let h=t,c=0,f=t.byteLength;if(typeof r=="object"&&r!==null)a=r;else if(typeof r=="number"){if(c=r,!Number.isSafeInteger(c))throw new RangeError("'byteOffset' must be an integer.");if(c<0||c>=h.byteLength)throw new RangeError(`'byteOffset' is out of range [0, ${h.byteLength}).`);if(f=t.byteLength-c,typeof i=="number"){if(f=i,!Number.isSafeInteger(f))throw new RangeError("'byteLength' must be an integer.");if(f<=0||c+f>h.byteLength)throw new RangeError(`'byteLength' is out of range (0, ${h.byteLength-c}].`);if(typeof n=="object"&&n!==null)a=n;else if(typeof n<"u")throw new TypeError("'options' must be an object.")}else if(typeof i<"u")throw new TypeError("'byteLength' must be a number.")}else if(typeof r<"u")throw new TypeError("'options' must be an object.");s=new Uint8Array(h,c,f)}else throw new TypeError("Unexpected argument[0]: must be 'path' or 'buffer'.");let[u,l]=await Rp(a),d=await u.createInferenceSessionHandler(s,l);return Wt("InferenceSession.create"),tt(),new Qp(d)}startProfiling(){this.handler.startProfiling()}endProfiling(){this.handler.endProfiling()}get inputNames(){return this.handler.inputNames}get outputNames(){return this.handler.outputNames}get inputMetadata(){return this.handler.inputMetadata}get outputMetadata(){return this.handler.outputMetadata}}}),My=q(()=>{"use strict";By(),$a=Xp}),Ry=q(()=>{"use strict"}),Ny=q(()=>{"use strict"}),Dy=q(()=>{"use strict"}),Py=q(()=>{"use strict"}),Jp={};br(Jp,{InferenceSession:()=>$a,TRACE:()=>qr,TRACE_EVENT_BEGIN:()=>Lt,TRACE_EVENT_END:()=>Wt,TRACE_FUNC_BEGIN:()=>mt,TRACE_FUNC_END:()=>tt,Tensor:()=>ft,env:()=>Oe,registerBackend:()=>nr});rt=q(()=>{"use strict";Iy(),Ey(),My(),Zp(),Ry(),Ny(),Yp(),Dy(),Py()}),va=q(()=>{"use strict"}),ec={};br(ec,{default:()=>tc});Uy=q(()=>{"use strict";dm(),ur(),xa(),sn="ort-wasm-proxy-worker",on=globalThis.self?.name===sn,on&&(self.onmessage=e=>{let{type:t,in:r}=e.data;try{switch(t){case"init-wasm":ka(r.wasm).then(()=>{La(r).then(()=>{postMessage({type:t})},i=>{postMessage({type:t,err:i})})},i=>{postMessage({type:t,err:i})});break;case"init-ep":{let{epName:i,env:n}=r;Wa(n,i).then(()=>{postMessage({type:t})},s=>{postMessage({type:t,err:s})});break}case"copy-from":{let{buffer:i}=r,n=Ti(i);postMessage({type:t,out:n});break}case"create":{let{model:i,options:n}=r;Va(i,n).then(s=>{postMessage({type:t,out:s})},s=>{postMessage({type:t,err:s})});break}case"release":Ga(r),postMessage({type:t});break;case"run":{let{sessionId:i,inputIndices:n,inputs:s,outputIndices:a,options:u}=r;Ha(i,n,s,a,new Array(a.length).fill(null),u).then(l=>{l.some(d=>d[3]!=="cpu")?postMessage({type:t,err:"Proxy does not support non-cpu tensor location."}):postMessage({type:t,out:l},ja([...s,...l]))},l=>{postMessage({type:t,err:l})});break}case"end-profiling":Fa(r),postMessage({type:t});break;default:}}catch(i){postMessage({type:t,err:i})}}),tc=on?null:e=>new Worker(e??Ze,{type:"module",name:sn})}),rc={};br(rc,{default:()=>ic});qy=q(()=>{"use strict";ic=Yo,Xo=globalThis.self?.name?.startsWith("em-pthread"),Xo&&Yo()}),xa=q(()=>{"use strict";va(),un=typeof location>"u"?void 0:location.origin,na=ht.url>"file:"&&ht.url<"file;",Qo=()=>{if(na){let e=URL;return new URL(new e("ort.bundle.min.mjs",ht.url).href,un).href}return ht.url},Ze=Qo(),nc=()=>{if(Ze&&!Ze.startsWith("blob:"))return Ze.substring(0,Ze.lastIndexOf("/")+1)},si=(e,t)=>{try{let r=t??Ze;return(r?new URL(e,r):new URL(e)).origin===un}catch{return!1}},Jo=(e,t)=>{let r=t??Ze;try{return(r?new URL(e,r):new URL(e)).href}catch{return}},eu=(e,t)=>`${t??"./"}${e}`,ln=async e=>{let t=await(await fetch(e,{credentials:"same-origin"})).blob();return URL.createObjectURL(t)},tu=async e=>(await import(e)).default,dn=(Uy(),Ur(ec)).default,ac=async()=>{if(!Ze)throw new Error("Failed to load proxy worker: cannot determine the script source URL.");if(si(Ze))return[void 0,dn()];let e=await ln(Ze);return[e,dn(e)]},pn=(qy(),Ur(rc)).default,sc=async(e,t,r,i)=>{let n=pn&&!(e||t);if(n)if(Ze)n=si(Ze)||i&&!r;else if(i&&!r)n=!0;else throw new Error("cannot determine the script source URL.");if(n)return[void 0,pn];{let s="ort-wasm-simd-threaded.jsep.mjs",a=e??Jo(s,t),u=r&&a&&!si(a,t),l=u?await ln(a):a??eu(s,t);return[u?l:void 0,await tu(l)]}}}),ur=q(()=>{"use strict";xa(),oi=!1,Sr=!1,hn=!1,ru=()=>{if(typeof SharedArrayBuffer>"u")return!1;try{return typeof MessageChannel<"u"&&new MessageChannel().port1.postMessage(new SharedArrayBuffer(1)),WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,5,4,1,3,1,1,10,11,1,9,0,65,0,254,16,2,0,26,11]))}catch{return!1}},iu=()=>{try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,30,1,28,0,65,0,253,15,253,12,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,253,186,1,26,11]))}catch{return!1}},nu=()=>{try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,19,1,17,0,65,1,253,15,65,2,253,15,65,3,253,15,253,147,2,11]))}catch{return!1}},ka=async e=>{if(oi)return Promise.resolve();if(Sr)throw new Error("multiple calls to 'initializeWebAssembly()' detected.");if(hn)throw new Error("previous call to 'initializeWebAssembly()' failed.");Sr=!0;let t=e.initTimeout,r=e.numThreads;if(e.simd!==!1){if(e.simd==="relaxed"){if(!nu())throw new Error("Relaxed WebAssembly SIMD is not supported in the current environment.")}else if(!iu())throw new Error("WebAssembly SIMD is not supported in the current environment.")}let i=ru();r>1&&!i&&(typeof self<"u"&&!self.crossOriginIsolated&&console.warn("env.wasm.numThreads is set to "+r+", but this will not work unless you enable crossOriginIsolated mode. See https://web.dev/cross-origin-isolation-guide/ for more info."),console.warn("WebAssembly multi-threading is not supported in the current environment. Falling back to single-threading."),e.numThreads=r=1);let n=e.wasmPaths,s=typeof n=="string"?n:void 0,a=n?.mjs,u=a?.href??a,l=n?.wasm,d=l?.href??l,h=e.wasmBinary,[c,f]=await sc(u,s,r>1,!!h||!!d),b=!1,y=[];if(t>0&&y.push(new Promise(_=>{setTimeout(()=>{b=!0,_()},t)})),y.push(new Promise((_,k)=>{let $={numThreads:r};if(h)$.wasmBinary=h,$.locateFile=w=>w;else if(d||s)$.locateFile=w=>d??s+w;else if(u&&u.indexOf("blob:")!==0)$.locateFile=w=>new URL(w,u).href;else if(c){let w=nc();w&&($.locateFile=I=>w+I)}f($).then(w=>{Sr=!1,oi=!0,cn=w,_(),c&&URL.revokeObjectURL(c)},w=>{Sr=!1,hn=!0,k(w)})})),await Promise.race(y),b)throw new Error(`WebAssembly backend initializing failed due to timeout: ${t}ms`)},Ce=()=>{if(oi&&cn)return cn;throw new Error("WebAssembly is not initialized yet.")}}),Sa=q(()=>{"use strict";ur(),ct=(e,t)=>{let r=Ce(),i=r.lengthBytesUTF8(e)+1,n=r._malloc(i);return r.stringToUTF8(e,n,i),t.push(n),n},$i=(e,t,r,i)=>{if(typeof e=="object"&&e!==null){if(r.has(e))throw new Error("Circular reference in options");r.add(e)}Object.entries(e).forEach(([n,s])=>{let a=t?t+n:n;if(typeof s=="object")$i(s,a+".",r,i);else if(typeof s=="string"||typeof s=="number")i(a,s.toString());else if(typeof s=="boolean")i(a,s?"1":"0");else throw new Error(`Can't handle extra config type: ${typeof s}`)})},ve=e=>{let t=Ce(),r=t.stackSave();try{let i=t.PTR_SIZE,n=t.stackAlloc(2*i);t._OrtGetLastError(n,n+i);let s=Number(t.getValue(n,i===4?"i32":"i64")),a=t.getValue(n+i,"*"),u=a?t.UTF8ToString(a):"";throw new Error(`${e} ERROR_CODE: ${s}, ERROR_MESSAGE: ${u}`)}finally{t.stackRestore(r)}}}),Ly=q(()=>{"use strict";ur(),Sa(),oc=e=>{let t=Ce(),r=0,i=[],n=e||{};try{if(e?.logSeverityLevel===void 0)n.logSeverityLevel=2;else if(typeof e.logSeverityLevel!="number"||!Number.isInteger(e.logSeverityLevel)||e.logSeverityLevel<0||e.logSeverityLevel>4)throw new Error(`log severity level is not valid: ${e.logSeverityLevel}`);if(e?.logVerbosityLevel===void 0)n.logVerbosityLevel=0;else if(typeof e.logVerbosityLevel!="number"||!Number.isInteger(e.logVerbosityLevel))throw new Error(`log verbosity level is not valid: ${e.logVerbosityLevel}`);e?.terminate===void 0&&(n.terminate=!1);let s=0;return e?.tag!==void 0&&(s=ct(e.tag,i)),r=t._OrtCreateRunOptions(n.logSeverityLevel,n.logVerbosityLevel,!!n.terminate,s),r===0&&ve("Can't create run options."),e?.extra!==void 0&&$i(e.extra,"",new WeakSet,(a,u)=>{let l=ct(a,i),d=ct(u,i);t._OrtAddRunConfigEntry(r,l,d)!==0&&ve(`Can't set a run config entry: ${a} - ${u}.`)}),[r,i]}catch(s){throw r!==0&&t._OrtReleaseRunOptions(r),i.forEach(a=>t._free(a)),s}}}),Wy=q(()=>{"use strict";ur(),Sa(),au=e=>{switch(e){case"disabled":return 0;case"basic":return 1;case"extended":return 2;case"layout":return 3;case"all":return 99;default:throw new Error(`unsupported graph optimization level: ${e}`)}},su=e=>{switch(e){case"sequential":return 0;case"parallel":return 1;default:throw new Error(`unsupported execution mode: ${e}`)}},ou=e=>{e.extra||(e.extra={}),e.extra.session||(e.extra.session={});let t=e.extra.session;t.use_ort_model_bytes_directly||(t.use_ort_model_bytes_directly="1"),e.executionProviders&&e.executionProviders.some(r=>(typeof r=="string"?r:r.name)==="webgpu")&&(e.enableMemPattern=!1)},Yt=(e,t,r,i)=>{let n=ct(t,i),s=ct(r,i);Ce()._OrtAddSessionConfigEntry(e,n,s)!==0&&ve(`Can't set a session config entry: ${t} - ${r}.`)},uu=async(e,t,r)=>{let i=t.executionProviders;for(let n of i){let s=typeof n=="string"?n:n.name,a=[];switch(s){case"webnn":if(s="WEBNN",Yt(e,"session.disable_quant_qdq","1",r),Yt(e,"session.disable_qdq_constant_folding","1",r),typeof n!="string"){let c=n?.deviceType;c&&Yt(e,"deviceType",c,r)}break;case"webgpu":if(s="JS",typeof n!="string"){let c=n;if(c?.preferredLayout){if(c.preferredLayout!=="NCHW"&&c.preferredLayout!=="NHWC")throw new Error(`preferredLayout must be either 'NCHW' or 'NHWC': ${c.preferredLayout}`);Yt(e,"preferredLayout",c.preferredLayout,r)}}break;case"wasm":case"cpu":continue;default:throw new Error(`not supported execution provider: ${s}`)}let u=ct(s,r),l=a.length,d=0,h=0;if(l>0){d=Ce()._malloc(l*Ce().PTR_SIZE),r.push(d),h=Ce()._malloc(l*Ce().PTR_SIZE),r.push(h);for(let c=0;c<l;c++)Ce().setValue(d+c*Ce().PTR_SIZE,a[c][0],"*"),Ce().setValue(h+c*Ce().PTR_SIZE,a[c][1],"*")}await Ce()._OrtAppendExecutionProvider(e,u,d,h,l)!==0&&ve(`Can't append execution provider: ${s}.`)}},uc=async e=>{let t=Ce(),r=0,i=[],n=e||{};ou(n);try{let s=au(n.graphOptimizationLevel??"all"),a=su(n.executionMode??"sequential"),u=typeof n.logId=="string"?ct(n.logId,i):0,l=n.logSeverityLevel??2;if(!Number.isInteger(l)||l<0||l>4)throw new Error(`log severity level is not valid: ${l}`);let d=n.logVerbosityLevel??0;if(!Number.isInteger(d)||d<0||d>4)throw new Error(`log verbosity level is not valid: ${d}`);let h=typeof n.optimizedModelFilePath=="string"?ct(n.optimizedModelFilePath,i):0;if(r=t._OrtCreateSessionOptions(s,!!n.enableCpuMemArena,!!n.enableMemPattern,a,!!n.enableProfiling,0,u,l,d,h),r===0&&ve("Can't create session options."),n.executionProviders&&await uu(r,n,i),n.enableGraphCapture!==void 0){if(typeof n.enableGraphCapture!="boolean")throw new Error(`enableGraphCapture must be a boolean value: ${n.enableGraphCapture}`);Yt(r,"enableGraphCapture",n.enableGraphCapture.toString(),i)}if(n.freeDimensionOverrides)for(let[c,f]of Object.entries(n.freeDimensionOverrides)){if(typeof c!="string")throw new Error(`free dimension override name must be a string: ${c}`);if(typeof f!="number"||!Number.isInteger(f)||f<0)throw new Error(`free dimension override value must be a non-negative integer: ${f}`);let b=ct(c,i);t._OrtAddFreeDimensionOverride(r,b,f)!==0&&ve(`Can't set a free dimension override: ${c} - ${f}.`)}return n.extra!==void 0&&$i(n.extra,"",new WeakSet,(c,f)=>{Yt(r,c,f,i)}),[r,i]}catch(s){throw r!==0&&t._OrtReleaseSessionOptions(r)!==0&&ve("Can't release session options."),i.forEach(a=>t._free(a)),s}}}),ae=q(()=>{"use strict";rr=e=>{switch(e){case"int8":return 3;case"uint8":return 2;case"bool":return 9;case"int16":return 5;case"uint16":return 4;case"int32":return 6;case"uint32":return 12;case"float16":return 10;case"float32":return 1;case"float64":return 11;case"string":return 8;case"int64":return 7;case"uint64":return 13;case"int4":return 22;case"uint4":return 21;default:throw new Error(`unsupported data type: ${e}`)}},zt=e=>{switch(e){case 3:return"int8";case 2:return"uint8";case 9:return"bool";case 5:return"int16";case 4:return"uint16";case 6:return"int32";case 12:return"uint32";case 10:return"float16";case 1:return"float32";case 11:return"float64";case 8:return"string";case 7:return"int64";case 13:return"uint64";case 22:return"int4";case 21:return"uint4";default:throw new Error(`unsupported data type: ${e}`)}},ir=(e,t)=>{let r=[-1,4,1,1,2,2,4,8,-1,1,2,8,4,8,-1,-1,-1,-1,-1,-1,-1,.5,.5][e],i=typeof t=="number"?t:t.reduce((n,s)=>n*s,1);return r>0?Math.ceil(i*r):void 0},Ei=e=>{switch(e){case"float16":return typeof Float16Array<"u"?Float16Array:Uint16Array;case"float32":return Float32Array;case"uint8":return Uint8Array;case"int8":return Int8Array;case"uint16":return Uint16Array;case"int16":return Int16Array;case"int32":return Int32Array;case"bool":return Uint8Array;case"float64":return Float64Array;case"uint32":return Uint32Array;case"int64":return BigInt64Array;case"uint64":return BigUint64Array;default:throw new Error(`unsupported type: ${e}`)}},vi=e=>{switch(e){case"verbose":return 0;case"info":return 1;case"warning":return 2;case"error":return 3;case"fatal":return 4;default:throw new Error(`unsupported logging level: ${e}`)}},Ia=e=>e==="float32"||e==="float16"||e==="int32"||e==="int64"||e==="uint32"||e==="uint8"||e==="bool"||e==="uint4"||e==="int4",Ta=e=>e==="float32"||e==="float16"||e==="int32"||e==="int64"||e==="uint32"||e==="uint64"||e==="int8"||e==="uint8"||e==="bool"||e==="uint4"||e==="int4",aa=e=>{switch(e){case"none":return 0;case"cpu":return 1;case"cpu-pinned":return 2;case"texture":return 3;case"gpu-buffer":return 4;case"ml-tensor":return 5;default:throw new Error(`unsupported data location: ${e}`)}}}),lc=q(()=>{"use strict";va(),Ea=async e=>{if(typeof e=="string"){let t=await fetch(e);if(!t.ok)throw new Error(`failed to load external data file: ${e}`);let r=t.headers.get("Content-Length"),i=r?parseInt(r,10):0;if(i<1073741824)return new Uint8Array(await t.arrayBuffer());{if(!t.body)throw new Error(`failed to load external data file: ${e}, no response body.`);let n=t.body.getReader(),s;try{s=new ArrayBuffer(i)}catch(u){if(u instanceof RangeError){let l=Math.ceil(i/65536);s=new WebAssembly.Memory({initial:l,maximum:l}).buffer}else throw u}let a=0;for(;;){let{done:u,value:l}=await n.read();if(u)break;let d=l.byteLength;new Uint8Array(s,a,d).set(l),a+=d}return new Uint8Array(s,0,i)}}else return e instanceof Blob?new Uint8Array(await e.arrayBuffer()):e instanceof Uint8Array?e:new Uint8Array(e)}}),Ct=q(()=>{"use strict";ae(),lu=["V","I","W","E","F"],du=(e,t)=>{console.log(`[${lu[e]},${new Date().toISOString()}]${t}`)},za=(e,t)=>{pu=e,cu=t},hu=(e,t)=>{let r=vi(e),i=vi(pu);r>=i&&du(r,typeof t=="function"?t():t)},be=(...e)=>{cu&&hu(...e)}}),ue=q(()=>{"use strict";fu=class{static calcMatMulShape(e,t){return e[1]!==t[0]?void 0:[e[0],t[1]]}},gr=class{static calcShape(e,t,r=!1){let i=e.length,n=t.length;if(i===0)return t;if(n===0)return e;let s=Math.max(e.length,t.length),a=new Array(s);if(r){if(i<2||n<2)return;let u=fu.calcMatMulShape([e[i-2],e[i-1]],[t[n-2],t[n-1]]);if(u===void 0)return;[a[s-2],a[s-1]]=u}for(let u=r?3:1;u<=s;u++){let l=i-u<0?1:e[i-u],d=n-u<0?1:t[n-u];if(l!==d&&l>1&&d>1)return;let h=Math.max(l,d);if(l&&d)a[s-u]=Math.max(l,d);else{if(h>1)return;a[s-u]=0}}return a}static isValidBroadcast(e,t){let r=e.length,i=t.length;if(r>i)return!1;for(let n=1;n<=r;n++)if(e[r-n]!==1&&e[r-n]!==t[i-n])return!1;return!0}},R=class _i{static size(t){return _i.getSizeFromDimensionRange(t,0,t.length)}static convertShape(t,r=4){let i=t.length;if(i===0)return[];let n=new Array(i),s=i-1;for(;s>=0;){if(t[s]%r===0){n[s]=t[s]/r;break}if(r%t[s]!==0)throw new Error("cannot convert shape");n[s]=1,r/=t[s],s--}for(s--;s>=0;s--)n[s]=t[s];return n}static sizeFromDimension(t,r){if(r<0||r>t.length)throw new Error(`invalid dimension of ${r} for sizeFromDimension as Tensor has ${t.length} dimensions.`);return _i.getSizeFromDimensionRange(t,r,t.length)}static sizeToDimension(t,r){if(r<0||r>t.length)throw new Error(`invalid dimension of ${r} for sizeToDimension as Tensor has ${t.length} dimensions.`);return _i.getSizeFromDimensionRange(t,0,r)}static getSizeFromDimensionRange(t,r,i){let n=1;for(let s=r;s<i;s++){if(t[s]<0)throw new Error("cannot get valid size from specified dimension range. Most likely the range contains negative values in them.");n*=Number(t[s])}return n}static computeStrides(t){let r=t.length;if(r===0)return[];if(r===1)return[1];let i=new Array(r);i[r-1]=1,i[r-2]=t[r-1];for(let n=r-3;n>=0;--n)i[n]=i[n+1]*t[n+1];return i}static normalizeAxis(t,r){if(t<-r&&t>=r)throw new Error("unsupported axis for this operation.");return t<0?t+r:t}static normalizeAxes(t,r){return t.map(i=>this.normalizeAxis(i,r??t.length))}static sortBasedOnPerm(t,r){return r?r.map(i=>t[i]):t.slice().reverse()}static padShape(t,r){let i=t.length;return t.map((n,s)=>n+r[s]+r[s+i])}static areEqual(t,r){return t.length!==r.length?!1:t.every((i,n)=>i===r[n])}},xi=class qt{static adjustPoolAttributes(t,r,i,n,s,a){if(!t&&i.length!==r.length-2)throw new Error("length of specified kernel shapes should be 2 less than length of input dimensions");if(t)for(let u=0;u<r.length-2;u++)u>=i.length?i.push(r[u+2]):i[u]=r[u+2];for(let u=0;u<i.length;u++)if(u<n.length){if(n[u]<0)throw new Error("strides should be greater than or equal to 1")}else n.push(1);for(let u=0;u<i.length;u++)if(u<s.length){if(s[u]<0)throw new Error("dilations should be greater than or equal to 1")}else s.push(1);for(let u=0;u<i.length*2;u++)if(u<a.length){if(a[u]<0)throw new Error("pad should be greater than or equal to 1")}else a.push(0);for(let u=0;u<i.length;u++){if(i[u]<=0)throw new Error("kernel shapes need to be greater than 0");if(a[u]>=i[u]||a[u+i.length]>=i[u])throw new Error("pads should be smaller than kernel")}}static adjustPadsBasedOnAutoPad(t,r,i,n,s,a,u){if(u){if(s.length!==2*(t.length-2))throw new Error("length of pads should be twice the length of data dimensions");if(r.length!==t.length-2)throw new Error("length of strides should be the length of data dimensions");if(n.length!==t.length-2)throw new Error("length of kernel shapes should be the length of data dimensions");for(let l=0;l<t.length-2;l++)qt.adjustPadAndReturnShape(t[l+(a?1:2)],r[l],i[l],n[l],s,l,l+t.length-2,u)}}static computePoolOutputShape(t,r,i,n,s,a,u,l=0){if(r.length<=0)throw new Error("input shape must be of size greater than 0");let d=[r[0],r[1]];return qt.computeShapeHelper(t,r,d,i,n,s,a,u,l),d}static computeConvOutputShape(t,r,i,n,s,a,u){if(t.length<=0||r.length<=0)throw new Error("invalid input tensor dims or invalid filter tensor dims");let l=[t[0],r[0]];return qt.computeShapeHelper(!1,t,l,i,n,s,a,u),l}static computeShapeHelper(t,r,i,n,s,a,u,l,d=0){if(t)for(let h=0;h<r.length-2;h++)i.push(1);else for(let h=0;h<r.length-2;h++)i.push(qt.adjustPadAndReturnShape(r[h+2],n[h],s[h],a[h],u,h,h+r.length-2,l,d))}static computeOutputSize(t,r,i,n,s){let a=Math.floor(t/r)+1;return s===1&&(a=Math.ceil(t/r)+1,(a-1)*r>=i+n&&(a-=1)),a}static adjustPadAndReturnShape(t,r,i,n,s,a,u,l,d=0){let h=i*(n-1)+1;if(l&&l!=="NOTSET")switch(l){case"VALID":return s[a]=0,s[u]=0,qt.computeOutputSize(t-h,r,t,0,d);case"SAME_LOWER":case"SAME_UPPER":if(i!==1)throw new Error("Dilation not supported for SAME_UPPER or SAME_LOWER");{let c=(Math.floor((t+r-1)/r)-1)*r+n-t;return s[a]=Math.floor(l==="SAME_LOWER"?(c+1)/2:c/2),s[u]=c-s[a],qt.computeOutputSize(t+s[a]+s[u]-h,r,t,s[a],d)}default:throw new Error("Unsupported AutoPad type")}else return qt.computeOutputSize(t+s[a]+s[u]-h,r,t,s[a],d)}},dc=class{static getShapeOfGemmResult(e,t,r,i,n){if(e.length!==2||r.length!==2)throw new Error("shape need to be of size 2");let s,a,u;t?(s=e[1],a=e[0]):(s=e[0],a=e[1]);let l=-1;if(i?(u=r[0],l=1):(u=r[1],l=0),r[l]!==a)throw new Error("dimension mismatch");if(s<=0||u<=0||a<=0)throw new Error("invalid shape specified");if(n&&!gr.isValidBroadcast(n,[s,u]))throw new Error("gemm: invalid bias shape for broadcast");return[s,u,a]}},pc=-34028234663852886e22,cc=34028234663852886e22}),hc=q(()=>{"use strict";ae(),Ca=(e,t)=>new(Ei(t))(e)}),Vy=q(()=>{"use strict";ae(),Ct(),fn=new Map([["float32",32],["float16",16],["int32",32],["uint32",32],["int64",64],["uint64",64],["int8",8],["uint8",8],["int4",4],["uint4",4]]),mu=(e,t)=>{if(t==="int32")return e;let r=fn.get(t);if(!r)throw new Error(`WebNN backend does not support data type: ${t}`);let i=r/8;if(e.byteLength%i!==0)throw new Error(`Invalid Uint8Array length - must be a multiple of ${i}.`);let n=e.byteLength/i,s=new(Ei(t))(e.buffer,e.byteOffset,n);switch(t){case"int64":case"uint64":{let a=new Int32Array(n);for(let u=0;u<n;u++){let l=s[u];if(l>2147483647n||l<-2147483648n)throw new Error("Can not convert int64 data to int32 - value out of range.");a[u]=Number(l)}return new Uint8Array(a.buffer)}case"int8":case"uint8":case"uint32":{if(t==="uint32"&&s.some(u=>u>2147483647))throw new Error("Can not convert uint32 data to int32 - value out of range.");let a=Int32Array.from(s,Number);return new Uint8Array(a.buffer)}default:throw new Error(`Unsupported data conversion from ${t} to 'int32'`)}},mn=(e,t)=>{if(t==="int32")return e;if(e.byteLength%4!==0)throw new Error("Invalid Uint8Array length - must be a multiple of 4 (int32).");let r=e.byteLength/4,i=new Int32Array(e.buffer,e.byteOffset,r);switch(t){case"int64":{let n=BigInt64Array.from(i,BigInt);return new Uint8Array(n.buffer)}case"uint64":{if(i.some(s=>s<0))throw new Error("Can not convert int32 data to uin64 - negative value found.");let n=BigUint64Array.from(i,BigInt);return new Uint8Array(n.buffer)}case"int8":{if(i.some(s=>s<-128||s>127))throw new Error("Can not convert int32 data to int8 - value out of range.");let n=Int8Array.from(i,Number);return new Uint8Array(n.buffer)}case"uint8":{if(i.some(n=>n<0||n>255))throw new Error("Can not convert int32 data to uint8 - value out of range.");return Uint8Array.from(i,Number)}case"uint32":{if(i.some(s=>s<0))throw new Error("Can not convert int32 data to uint32 - negative value found.");let n=Uint32Array.from(i,Number);return new Uint8Array(n.buffer)}default:throw new Error(`Unsupported data conversion from 'int32' to ${t}`)}},gu=1,gn=()=>gu++,yu=new Map([["int8","int32"],["uint8","int32"],["uint32","int32"],["int64","int32"]]),yn=(e,t)=>{let r=fn.get(e);if(!r)throw new Error(`WebNN backend does not support data type: ${e}`);return t.length>0?Math.ceil(t.reduce((i,n)=>i*n)*r/8):0},bn=class{constructor(e){this.isDataConverted=!1;let{sessionId:t,context:r,tensor:i,dataType:n,shape:s,fallbackDataType:a}=e;this.sessionId=t,this.mlContext=r,this.mlTensor=i,this.dataType=n,this.tensorShape=s,this.fallbackDataType=a}get tensor(){return this.mlTensor}get type(){return this.dataType}get fallbackType(){return this.fallbackDataType}get shape(){return this.tensorShape}get byteLength(){return yn(this.dataType,this.tensorShape)}destroy(){be("verbose",()=>"[WebNN] TensorWrapper.destroy"),this.mlTensor.destroy()}write(e){this.mlContext.writeTensor(this.mlTensor,e)}async read(e){if(this.fallbackDataType){let t=await this.mlContext.readTensor(this.mlTensor),r=mn(new Uint8Array(t),this.dataType);if(e){(e instanceof ArrayBuffer?new Uint8Array(e):new Uint8Array(e.buffer,e.byteOffset,e.byteLength)).set(r);return}else return new Uint8Array(r).buffer}else return e?this.mlContext.readTensor(this.mlTensor,e):this.mlContext.readTensor(this.mlTensor)}canReuseTensor(e,t,r){return this.mlContext===e&&this.dataType===t&&this.tensorShape.length===r.length&&this.tensorShape.every((i,n)=>i===r[n])}setIsDataConverted(e){this.isDataConverted=e}},_n=class{constructor(e,t){this.tensorManager=e,this.wrapper=t}get tensorWrapper(){return this.wrapper}releaseTensor(){this.tensorWrapper&&(this.tensorManager.releaseTensor(this.tensorWrapper),this.wrapper=void 0)}async ensureTensor(e,t,r,i){let n=this.tensorManager.getMLContext(e),s=this.tensorManager.getMLOpSupportLimits(e),a;if(!s?.input.dataTypes.includes(t)){if(a=yu.get(t),!a||!s?.input.dataTypes.includes(a))throw new Error(`WebNN backend does not support data type: ${t}`);be("verbose",()=>`[WebNN] TensorIdTracker.ensureTensor: fallback dataType from ${t} to ${a}`)}if(this.wrapper){if(this.wrapper.canReuseTensor(n,t,r))return this.wrapper.tensor;if(i){if(this.wrapper.byteLength!==yn(t,r))throw new Error("Unable to copy data to tensor with different size.");this.activeUpload=new Uint8Array(await this.wrapper.read())}this.tensorManager.releaseTensor(this.wrapper)}let u=typeof MLTensorUsage>"u"?void 0:MLTensorUsage.READ|MLTensorUsage.WRITE;return this.wrapper=await this.tensorManager.getCachedTensor(e,t,r,u,!0,!0,a),i&&this.activeUpload&&(this.wrapper.write(this.activeUpload),this.activeUpload=void 0),this.wrapper.tensor}upload(e){let t=e;if(this.wrapper){if(this.wrapper.fallbackType)if(this.wrapper.fallbackType==="int32")t=mu(e,this.wrapper.type),this.wrapper.setIsDataConverted(!0);else throw new Error(`Unsupported fallback data type: ${this.wrapper.fallbackType}`);if(e.byteLength===this.wrapper.byteLength){this.wrapper.write(t);return}else be("verbose",()=>"Data size does not match tensor size. Releasing tensor."),this.releaseTensor()}this.activeUpload?this.activeUpload.set(t):this.activeUpload=new Uint8Array(t)}async download(e){if(this.activeUpload){let t=this.wrapper?.isDataConverted?mn(this.activeUpload,this.wrapper?.type):this.activeUpload;if(e){e instanceof ArrayBuffer?new Uint8Array(e).set(t):new Uint8Array(e.buffer,e.byteOffset,e.byteLength).set(t);return}else return t.buffer}if(!this.wrapper)throw new Error("Tensor has not been created.");return e?this.wrapper.read(e):this.wrapper.read()}},bu=class{constructor(e){this.backend=e,this.tensorTrackersById=new Map,this.freeTensors=[],this.externalTensors=new Set}getMLContext(e){let t=this.backend.getMLContext(e);if(!t)throw new Error("MLContext not found for session.");return t}getMLOpSupportLimits(e){return this.backend.getMLOpSupportLimits(e)}reserveTensorId(){let e=gn();return this.tensorTrackersById.set(e,new _n(this)),e}releaseTensorId(e){let t=this.tensorTrackersById.get(e);t&&(this.tensorTrackersById.delete(e),t.tensorWrapper&&this.releaseTensor(t.tensorWrapper))}async ensureTensor(e,t,r,i,n){be("verbose",()=>`[WebNN] TensorManager.ensureTensor {tensorId: ${t}, dataType: ${r}, shape: ${i}, copyOld: ${n}}`);let s=this.tensorTrackersById.get(t);if(!s)throw new Error("Tensor not found.");return s.ensureTensor(e,r,i,n)}upload(e,t){let r=this.tensorTrackersById.get(e);if(!r)throw new Error("Tensor not found.");r.upload(t)}async download(e,t){be("verbose",()=>`[WebNN] TensorManager.download {tensorId: ${e}, dstBuffer: ${t?.byteLength}}`);let r=this.tensorTrackersById.get(e);if(!r)throw new Error("Tensor not found.");return r.download(t)}releaseTensorsForSession(e){for(let t of this.freeTensors)t.sessionId===e&&t.destroy();this.freeTensors=this.freeTensors.filter(t=>t.sessionId!==e)}registerTensor(e,t,r,i){let n=this.getMLContext(e),s=gn(),a=new bn({sessionId:e,context:n,tensor:t,dataType:r,shape:i});return this.tensorTrackersById.set(s,new _n(this,a)),this.externalTensors.add(a),s}async getCachedTensor(e,t,r,i,n,s,a){let u=this.getMLContext(e);for(let[d,h]of this.freeTensors.entries())if(h.canReuseTensor(u,t,r)){be("verbose",()=>`[WebNN] Reusing tensor {dataType: ${t}, ${a?`fallbackDataType: ${a},`:""} shape: ${r}`);let c=this.freeTensors.splice(d,1)[0];return c.sessionId=e,c}be("verbose",()=>`[WebNN] MLContext.createTensor {dataType: ${t}, ${a?`fallbackDataType: ${a},`:""} shape: ${r}}`);let l=await u.createTensor({dataType:a??t,shape:r,dimensions:r,usage:i,writable:n,readable:s});return new bn({sessionId:e,context:u,tensor:l,dataType:t,shape:r,fallbackDataType:a})}releaseTensor(e){this.externalTensors.has(e)&&this.externalTensors.delete(e),this.freeTensors.push(e)}},fc=(...e)=>new bu(...e)}),Gy=q(()=>{"use strict";ae(),ur(),hc(),Vy(),Ct(),Ir=new Map([[1,"float32"],[10,"float16"],[6,"int32"],[12,"uint32"],[7,"int64"],[13,"uint64"],[22,"int4"],[21,"uint4"],[3,"int8"],[2,"uint8"],[9,"uint8"]]),_u=(e,t)=>{if(e===t)return!0;if(e===void 0||t===void 0)return!1;let r=Object.keys(e).sort(),i=Object.keys(t).sort();return r.length===i.length&&r.every((n,s)=>n===i[s]&&e[n]===t[n])},mc=class{constructor(e){this.tensorManager=fc(this),this.mlContextBySessionId=new Map,this.sessionIdsByMLContext=new Map,this.mlContextCache=[],this.sessionGraphInputs=new Map,this.sessionGraphOutputs=new Map,this.temporaryGraphInputs=[],this.temporaryGraphOutputs=[],this.temporarySessionTensorIds=new Map,this.mlOpSupportLimitsBySessionId=new Map,za(e.logLevel,!!e.debug)}get currentSessionId(){if(this.activeSessionId===void 0)throw new Error("No active session");return this.activeSessionId}onRunStart(e){be("verbose",()=>`[WebNN] onRunStart {sessionId: ${e}}`),this.activeSessionId=e}onRunEnd(e){be("verbose",()=>`[WebNN] onRunEnd {sessionId: ${e}}`);let t=this.temporarySessionTensorIds.get(e);if(t){for(let r of t)be("verbose",()=>`[WebNN] releasing temporary tensor {tensorId: ${r}}`),this.tensorManager.releaseTensorId(r);this.temporarySessionTensorIds.delete(e),this.activeSessionId=void 0}}async createMLContext(e){if(e instanceof GPUDevice){let r=this.mlContextCache.findIndex(i=>i.gpuDevice===e);if(r!==-1)return this.mlContextCache[r].mlContext;{let i=await navigator.ml.createContext(e);return this.mlContextCache.push({gpuDevice:e,mlContext:i}),i}}else if(e===void 0){let r=this.mlContextCache.findIndex(i=>i.options===void 0&&i.gpuDevice===void 0);if(r!==-1)return this.mlContextCache[r].mlContext;{let i=await navigator.ml.createContext();return this.mlContextCache.push({mlContext:i}),i}}let t=this.mlContextCache.findIndex(r=>_u(r.options,e));if(t!==-1)return this.mlContextCache[t].mlContext;{let r=await navigator.ml.createContext(e);return this.mlContextCache.push({options:e,mlContext:r}),r}}registerMLContext(e,t){this.mlContextBySessionId.set(e,t);let r=this.sessionIdsByMLContext.get(t);r||(r=new Set,this.sessionIdsByMLContext.set(t,r)),r.add(e),this.mlOpSupportLimitsBySessionId.has(e)||this.mlOpSupportLimitsBySessionId.set(e,t.opSupportLimits()),this.temporaryGraphInputs.length>0&&(this.sessionGraphInputs.set(e,this.temporaryGraphInputs),this.temporaryGraphInputs=[]),this.temporaryGraphOutputs.length>0&&(this.sessionGraphOutputs.set(e,this.temporaryGraphOutputs),this.temporaryGraphOutputs=[])}onReleaseSession(e){this.sessionGraphInputs.delete(e),this.sessionGraphOutputs.delete(e);let t=this.mlContextBySessionId.get(e);if(!t)return;this.tensorManager.releaseTensorsForSession(e),this.mlContextBySessionId.delete(e),this.mlOpSupportLimitsBySessionId.delete(e);let r=this.sessionIdsByMLContext.get(t);if(r.delete(e),r.size===0){this.sessionIdsByMLContext.delete(t);let i=this.mlContextCache.findIndex(n=>n.mlContext===t);i!==-1&&this.mlContextCache.splice(i,1)}}getMLContext(e){return this.mlContextBySessionId.get(e)}getMLOpSupportLimits(e){return this.mlOpSupportLimitsBySessionId.get(e)}reserveTensorId(){return this.tensorManager.reserveTensorId()}releaseTensorId(e){be("verbose",()=>`[WebNN] releaseTensorId {tensorId: ${e}}`),this.tensorManager.releaseTensorId(e)}async ensureTensor(e,t,r,i,n){let s=Ir.get(r);if(!s)throw new Error(`Unsupported ONNX data type: ${r}`);return this.tensorManager.ensureTensor(e??this.currentSessionId,t,s,i,n)}async createTemporaryTensor(e,t,r){be("verbose",()=>`[WebNN] createTemporaryTensor {onnxDataType: ${t}, shape: ${r}}`);let i=Ir.get(t);if(!i)throw new Error(`Unsupported ONNX data type: ${t}`);let n=this.tensorManager.reserveTensorId();await this.tensorManager.ensureTensor(e,n,i,r,!1);let s=this.temporarySessionTensorIds.get(e);return s?s.push(n):this.temporarySessionTensorIds.set(e,[n]),n}uploadTensor(e,t){if(!Ce().shouldTransferToMLTensor)throw new Error("Trying to upload to a MLTensor while shouldTransferToMLTensor is false");be("verbose",()=>`[WebNN] uploadTensor {tensorId: ${e}, data: ${t.byteLength}}`),this.tensorManager.upload(e,t)}async downloadTensor(e,t){return this.tensorManager.download(e,t)}createMLTensorDownloader(e,t){return async()=>{let r=await this.tensorManager.download(e);return Ca(r,t)}}registerMLTensor(e,t,r,i){let n=Ir.get(r);if(!n)throw new Error(`Unsupported ONNX data type: ${r}`);let s=this.tensorManager.registerTensor(e,t,n,i);return be("verbose",()=>`[WebNN] registerMLTensor {tensor: ${t}, dataType: ${n}, dimensions: ${i}} -> {tensorId: ${s}}`),s}registerGraphInput(e){this.temporaryGraphInputs.push(e)}registerGraphOutput(e){this.temporaryGraphOutputs.push(e)}isGraphInput(e,t){let r=this.sessionGraphInputs.get(e);return r?r.includes(t):!1}isGraphOutput(e,t){let r=this.sessionGraphOutputs.get(e);return r?r.includes(t):!1}isGraphInputOutputTypeSupported(e,t,r=!0){let i=Ir.get(rr(t)),n=this.mlOpSupportLimitsBySessionId.get(e);return typeof i>"u"?!1:r?!!n?.input.dataTypes.includes(i):!!n?.output.dataTypes.includes(i)}flush(){}}}),Aa=q(()=>{"use strict"}),Hy=q(()=>{"use strict";Ct(),Aa(),wn=new Map([[64,250],[128,200],[256,200],[512,200],[2048,230],[4096,200],[8192,50],[16384,50],[32768,50],[65536,50],[131072,50],[262144,50],[524288,50],[1048576,50],[2097152,30],[4194304,20],[8388608,10],[12582912,10],[16777216,10],[26214400,15],[33554432,22],[44236800,2],[58982400,6],[67108864,6],[134217728,6],[167772160,6]]),ui=[],li=e=>Math.ceil(Number(e)/16)*16,wu=e=>{for(let t=0;t<ui.length;t++){let r=ui[t];if(e<=r)return r}return Math.ceil(e/16)*16},$u=1,$n=()=>$u++,sa=async(e,t,r,i)=>{let n=li(r),s=e.device.createBuffer({size:n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});try{let a=e.getCommandEncoder();e.endComputePass(),a.copyBufferToBuffer(t,0,s,0,n),e.flush(),await s.mapAsync(GPUMapMode.READ);let u=s.getMappedRange();if(i){let l=i();return l.set(new Uint8Array(u,0,r)),l}else return new Uint8Array(u.slice(0,r))}finally{s.destroy()}},vu=class{constructor(e){this.backend=e,this.storageCache=new Map,this.freeBuffers=new Map,this.freeUniformBuffers=new Map,this.buffersPending=[],this.capturedPendingBuffers=new Map;for(let[t]of wn)ui.push(t),this.freeBuffers.set(t,[]),this.freeUniformBuffers.set(t,[]);this.sessionCount=0}upload(e,t){let r=t.buffer,i=t.byteOffset,n=t.byteLength,s=li(n),a=this.storageCache.get(e);if(!a)throw new Error("gpu data for uploading does not exist");if(Number(a.originalSize)!==n)throw new Error(`inconsistent data size. gpu data size=${a.originalSize}, data size=${n}`);if(s===n&&i%4===0)this.backend.device.queue.writeBuffer(a.gpuData.buffer,0,r,i,n);else{let u=new Uint8Array(s);u.set(t),this.backend.device.queue.writeBuffer(a.gpuData.buffer,0,u,0,s)}be("verbose",()=>`[WebGPU] GpuDataManager.upload(id=${e})`)}memcpy(e,t){let r=this.storageCache.get(e);if(!r)throw new Error("source gpu data for memcpy does not exist");let i=this.storageCache.get(t);if(!i)throw new Error("destination gpu data for memcpy does not exist");if(r.originalSize!==i.originalSize)throw new Error("inconsistent source and destination gpu data size");let n=li(r.originalSize),s=this.backend.getCommandEncoder();this.backend.endComputePass(),s.copyBufferToBuffer(r.gpuData.buffer,0,i.gpuData.buffer,0,n)}registerExternalBuffer(e,t,r){let i;if(r){if(i=r[0],e===r[1])return be("verbose",()=>`[WebGPU] GpuDataManager.registerExternalBuffer(size=${t}) => id=${i}, buffer is the same, skip.`),i;if(this.backend.capturedCommandList.has(this.backend.currentSessionId))throw new Error(`Registering a different external buffer under graph capture mode is not supported yet.
             Please use the previous external buffer!`)}else i=$n();return this.storageCache.set(i,{gpuData:{id:i,type:0,buffer:e},originalSize:t}),be("verbose",()=>`[WebGPU] GpuDataManager.registerExternalBuffer(size=${t}) => id=${i}, registered.`),i}unregisterExternalBuffer(e){e!==void 0&&(this.storageCache.delete(e),be("verbose",()=>`[WebGPU] GpuDataManager.unregisterExternalBuffer() => id=${e}`))}create(e,t=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST){let r=wu(e),i,n=(t&GPUBufferUsage.STORAGE)===GPUBufferUsage.STORAGE,s=(t&GPUBufferUsage.UNIFORM)===GPUBufferUsage.UNIFORM;if(n||s){let u=(n?this.freeBuffers:this.freeUniformBuffers).get(r);u?u.length>0?i=u.pop():i=this.backend.device.createBuffer({size:r,usage:t}):i=this.backend.device.createBuffer({size:r,usage:t})}else i=this.backend.device.createBuffer({size:r,usage:t});let a={id:$n(),type:0,buffer:i};return this.storageCache.set(a.id,{gpuData:a,originalSize:Number(e)}),be("verbose",()=>`[WebGPU] GpuDataManager.create(size=${e}) => id=${a.id}`),a}get(e){return this.storageCache.get(e)?.gpuData}release(e){let t=typeof e=="bigint"?Number(e):e,r=this.storageCache.get(t);if(!r){if(this.storageCache.size===0)return 0;throw new Error("releasing data does not exist")}return be("verbose",()=>`[WebGPU] GpuDataManager.release(id=${t}), gpuDataId=${r.gpuData.id}`),this.storageCache.delete(t),this.buffersPending.push(r.gpuData.buffer),r.originalSize}async download(e,t){let r=this.storageCache.get(Number(e));if(!r)throw new Error("data does not exist");await sa(this.backend,r.gpuData.buffer,r.originalSize,t)}refreshPendingBuffers(){if(this.buffersPending.length!==0)if(this.backend.sessionStatus==="default"){for(let e of this.buffersPending){let t=wn.get(e.size);if((e.usage&GPUBufferUsage.STORAGE)===GPUBufferUsage.STORAGE){let r=this.freeBuffers.get(e.size)||[];t===void 0||r.length>=t?e.destroy():r.push(e)}else if((e.usage&GPUBufferUsage.UNIFORM)===GPUBufferUsage.UNIFORM){let r=this.freeUniformBuffers.get(e.size)||[];t===void 0||r.length>=t?e.destroy():r.push(e)}else e.destroy()}this.buffersPending=[]}else{let e=this.capturedPendingBuffers.get(this.backend.currentSessionId);e||(e=[],this.capturedPendingBuffers.set(this.backend.currentSessionId,e));for(let t of this.buffersPending)e.push(t);this.buffersPending=[]}}dispose(){this.freeBuffers.forEach(e=>{e.forEach(t=>{t.destroy()})}),this.freeUniformBuffers.forEach(e=>{e.forEach(t=>{t.destroy()})}),this.storageCache.forEach(e=>{e.gpuData.buffer.destroy()}),this.capturedPendingBuffers.forEach(e=>{e.forEach(t=>{t.destroy()})}),this.storageCache=new Map,this.freeBuffers=new Map,this.freeUniformBuffers=new Map,this.capturedPendingBuffers=new Map}onCreateSession(){this.sessionCount+=1}onReleaseSession(e){let t=this.capturedPendingBuffers.get(e);t&&(t.forEach(r=>{r.destroy()}),this.capturedPendingBuffers.delete(e)),this.sessionCount-=1,this.sessionCount===0&&(be("warning",()=>"[WebGPU] Clearing webgpu buffer cache"),this.storageCache.forEach(r=>{r.gpuData.buffer.destroy()}),this.storageCache=new Map)}},gc=(...e)=>new vu(...e)}),Re=q(()=>{"use strict";xu=class{constructor(e){Object.assign(this,e)}get cacheKey(){return this.key||(this.key=Object.getOwnPropertyNames(this).sort().map(e=>`${this[e]}`).join(";")),this.key}},$e=e=>new xu(e)}),le=q(()=>{"use strict";ae(),ue(),yr=64,di=(e,t)=>{if(t===3)throw new Error("vec3 has same alignment as vec4, use vec4 instead");switch(Number(e)){case 10:return t>1?`vec${t}<f16>`:"f16";case 1:return t>1?`vec${t}<f32>`:"f32";case 6:return t>1?`vec${t}<i32>`:"i32";case 12:return t>1?`vec${t}<u32>`:"u32";case 7:if(t>1)throw new Error("currently not supported vecX of uint64 yet");return["vec2<u32>","i32"];case 13:if(t>1)throw new Error("currently not supported vecX of uint64 yet");return["vec2<u32>","u32"];case 9:if(t!==4)throw new Error("bool must be vec4");return["u32","vec4<bool>"];case 22:return"i32";case 21:return"u32";default:throw new Error(`Unknown data type: ${e}`)}},We=(e,t=1)=>{let r=di(e,t);return typeof r=="string"?r:r[0]},Le=(e,t=1)=>{let r=di(e,t);return typeof r=="string"?r:r[1]},te=(...e)=>{let t=[];return e.forEach(r=>{r.length!==0&&t.push({type:12,data:r},{type:12,data:R.computeStrides(r)})}),t},Me=e=>e%4===0?4:e%2===0?2:1,oa=(e="f32",t,r="0")=>!t||t===1?`${e}(${r})`:`vec${t}<${e}>(${r})`,mr=(e,t,r)=>e==="f32"?r:t===1?`f32(${r})`:`vec${t}<f32>(${r})`,Vt=(e,t)=>t===4?`(${e}.x + ${e}.y + ${e}.z + ${e}.w)`:t===2?`(${e}.x + ${e}.y)`:t===3?`(${e}.x + ${e}.y + ${e}.z)`:e,ee=(e,t,r,i)=>e.startsWith("uniforms.")&&r>4?typeof t=="string"?i==="f16"?`${e}[(${t}) / 8][(${t}) % 8 / 4][(${t}) % 8 % 4]`:`${e}[(${t}) / 4][(${t}) % 4]`:i==="f16"?`${e}[${Math.floor(t/8)}][${Math.floor(t%8/4)}][${t%8%4}]`:`${e}[${Math.floor(t/4)}][${t%4}]`:r>1?`${e}[${t}]`:e,Tr=(e,t,r,i,n)=>{let s=typeof r=="number",a=s?r:r.length,u=[...new Array(a).keys()],l=a<2?"u32":a<=4?`vec${a}<u32>`:`array<u32, ${a}>`,d=di(t,n),h=typeof d=="string"?d:d[1],c=typeof d=="string"?d:d[0],f={indices:l,value:h,storage:c,tensor:t},b=U=>typeof U=="string"?U:`${U}u`,y={offsetToIndices:!1,indicesToOffset:!1,broadcastedIndicesToOffset:!1,set:!1,setByIndices:!1,get:!1,getByIndices:!1},_=s?"uniforms.":"",k=`${_}${e}_shape`,$=`${_}${e}_strides`,w="";for(let U=0;U<a-1;U++)w+=`
    let dim${U} = current / ${ee($,U,a)};
    let rest${U} = current % ${ee($,U,a)};
    indices[${U}] = dim${U};
    current = rest${U};
    `;w+=`indices[${a-1}] = current;`;let I=a<2?"":`
  fn o2i_${e}(offset: u32) -> ${f.indices} {
    var indices: ${f.indices};
    var current = offset;
    ${w}
    return indices;
  }`,S=U=>(y.offsetToIndices=!0,a<2?U:`o2i_${e}(${U})`),T=[];if(a>=2)for(let U=a-1;U>=0;U--)T.push(`${ee($,U,a)} * (indices[${U}])`);let C=a<2?"":`
  fn i2o_${e}(indices: ${f.indices}) -> u32 {
    return ${T.join("+")};
  }`,A=U=>(y.indicesToOffset=!0,a<2?U:`i2o_${e}(${U})`),x=(...U)=>a===0?"0u":`${f.indices}(${U.map(b).join(",")})`,P=(U,ie)=>a<2?`${U}`:`${ee(U,ie,a)}`,V=(U,ie,J)=>a<2?`${U}=${J};`:`${ee(U,ie,a)}=${J};`,K={},H=(U,ie)=>{y.broadcastedIndicesToOffset=!0;let J=`${ie.name}broadcastedIndicesTo${e}Offset`;if(J in K)return`${J}(${U})`;let Y=[];for(let xe=a-1;xe>=0;xe--){let Pe=ie.indicesGet("outputIndices",xe+ie.rank-a);Y.push(`${P($,xe)} * (${Pe} % ${P(k,xe)})`)}return K[J]=`fn ${J}(outputIndices: ${ie.type.indices}) -> u32 {
             return ${Y.length>0?Y.join("+"):"0u"};
           }`,`${J}(${U})`},j=(U,ie)=>(()=>{if(f.storage===f.value)return`${e}[${U}]=${ie};`;if(f.storage==="vec2<u32>"&&f.value==="i32")return`${e}[${U}]=vec2<u32>(u32(${ie}), select(0u, 0xFFFFFFFFu, ${ie} < 0));`;if(f.storage==="vec2<u32>"&&f.value==="u32")return`${e}[${U}]=vec2<u32>(u32(${ie}), 0u);`;if(f.storage==="u32"&&f.value==="vec4<bool>")return`${e}[${U}]=dot(vec4<u32>(0x1, 0x100, 0x10000, 0x1000000), vec4<u32>(${ie}));`;throw new Error(`not supported combination of storage type ${f.storage} and value type ${f.value} yet`)})(),de=U=>(()=>{if(f.storage===f.value)return`${e}[${U}]`;if(f.storage==="vec2<u32>"&&f.value==="i32")return`i32(${e}[${U}].x)`;if(f.storage==="vec2<u32>"&&f.value==="u32")return`u32(${e}[${U}].x)`;if(f.storage==="u32"&&f.value==="vec4<bool>")return`vec4<bool>(bool(${e}[${U}] & 0xFFu), bool(${e}[${U}] & 0xFF00u), bool(${e}[${U}] & 0xFF0000u), bool(${e}[${U}] & 0xFF000000u))`;throw new Error(`not supported combination of storage type ${f.storage} and value type ${f.value} yet`)})(),O=a<2?"":`
  fn get_${e}ByIndices(indices: ${f.indices}) -> ${h} {
    return ${de(`i2o_${e}(indices)`)};
  }`,L=a<2?"":(()=>{let U=u.map(J=>`d${J}: u32`).join(", "),ie=u.map(J=>`d${J}`).join(", ");return`
  fn get_${e}(${U}) -> ${h} {
    return get_${e}ByIndices(${x(ie)});
  }`})(),ne=(...U)=>{if(U.length!==a)throw new Error(`indices length must be ${a}`);let ie=U.map(b).join(",");return a===0?de("0u"):a===1?de(ie[0]):(y.get=!0,y.getByIndices=!0,y.indicesToOffset=!0,`get_${e}(${ie})`)},re=U=>a<2?de(U):(y.getByIndices=!0,y.indicesToOffset=!0,`get_${e}ByIndices(${U})`),X=a<2?"":`
  fn set_${e}ByIndices(indices: ${f.indices}, value: ${h}) {
    ${j(`i2o_${e}(indices)`,"value")}
  }`,pe=a<2?"":(()=>{let U=u.map(J=>`d${J}: u32`).join(", "),ie=u.map(J=>`d${J}`).join(", ");return`
  fn set_${e}(${U}, value: ${h}) {
    set_${e}ByIndices(${x(ie)}, value);
  }`})();return{impl:()=>{let U=[],ie=!1;return y.offsetToIndices&&(U.push(I),ie=!0),y.indicesToOffset&&(U.push(C),ie=!0),y.broadcastedIndicesToOffset&&(Object.values(K).forEach(J=>U.push(J)),ie=!0),y.set&&(U.push(pe),ie=!0),y.setByIndices&&(U.push(X),ie=!0),y.get&&(U.push(L),ie=!0),y.getByIndices&&(U.push(O),ie=!0),!s&&ie&&U.unshift(`const ${k} = ${f.indices}(${r.join(",")});`,`const ${$} = ${f.indices}(${R.computeStrides(r).join(",")});`),U.join(`
`)},type:f,offsetToIndices:S,indicesToOffset:A,broadcastedIndicesToOffset:H,indices:x,indicesGet:P,indicesSet:V,set:(...U)=>{if(U.length!==a+1)throw new Error(`indices length must be ${a}`);let ie=U[a];if(typeof ie!="string")throw new Error("value must be string");let J=U.slice(0,a).map(b).join(",");return a===0?j("0u",ie):a===1?j(J[0],ie):(y.set=!0,y.setByIndices=!0,y.indicesToOffset=!0,`set_${e}(${J}, ${ie})`)},setByOffset:j,setByIndices:(U,ie)=>a<2?j(U,ie):(y.setByIndices=!0,y.indicesToOffset=!0,`set_${e}ByIndices(${U}, ${ie});`),get:ne,getByOffset:de,getByIndices:re,usage:i,name:e,strides:$,shape:k,rank:a}},N=(e,t,r,i=1)=>Tr(e,t,r,"input",i),Q=(e,t,r,i=1)=>Tr(e,t,r,"output",i),yc=(e,t,r)=>Tr(e,t,r,"atomicOutput",1),Oa=(e,t,r,i=1)=>Tr(e,t,r,"internal",i),ku=class{constructor(e,t){this.normalizedDispatchGroup=e,this.limits=t,this.internalVariables=[],this.variables=[],this.uniforms=[],this.variableIndex=0}guardAgainstOutOfBoundsWorkgroupSizes(e){return`if (global_idx >= ${typeof e=="number"?`${e}u`:e}) { return; }`}mainStart(e=yr){let t=typeof e=="number"?e:e[0],r=typeof e=="number"?1:e[1],i=typeof e=="number"?1:e[2];if(t>this.limits.maxComputeWorkgroupSizeX||r>this.limits.maxComputeWorkgroupSizeY||i>this.limits.maxComputeWorkgroupSizeZ)throw new Error(`workgroup size [${t}, ${r}, ${i}] exceeds the maximum workgroup size [${this.limits.maxComputeWorkgroupSizeX}, ${this.limits.maxComputeWorkgroupSizeY}, ${this.limits.maxComputeWorkgroupSizeZ}].`);if(t*r*i>this.limits.maxComputeInvocationsPerWorkgroup)throw new Error(`workgroup size [${t}, ${r}, ${i}] exceeds the maximum workgroup invocations ${this.limits.maxComputeInvocationsPerWorkgroup}.`);let n=this.normalizedDispatchGroup[1]===1&&this.normalizedDispatchGroup[2]===1,s=n?`@builtin(global_invocation_id) global_id : vec3<u32>,
    @builtin(workgroup_id) workgroup_id : vec3<u32>,
    @builtin(local_invocation_index) local_idx : u32,
    @builtin(local_invocation_id) local_id : vec3<u32>`:`@builtin(global_invocation_id) global_id : vec3<u32>,
                                             @builtin(local_invocation_id) local_id : vec3<u32>,
    @builtin(local_invocation_index) local_idx : u32,
    @builtin(workgroup_id) workgroup_id : vec3<u32>,
    @builtin(num_workgroups) num_workgroups : vec3<u32>`,a=n?`let global_idx = global_id.x;
         let workgroup_index = workgroup_id.x;`:`let workgroup_index = workgroup_id.z * num_workgroups[0] * num_workgroups[1] +
             workgroup_id.y * num_workgroups[0] + workgroup_id.x;
         let global_idx = workgroup_index * ${t*r*i}u + local_idx;`;return`@compute @workgroup_size(${t}, ${r}, ${i})
  fn main(${s}) {
    ${a}
  `}appendVariableUniforms(e){e.rank!==0&&(e.shape.startsWith("uniforms.")&&this.uniforms.push({name:e.shape.replace("uniforms.",""),type:"u32",length:e.rank}),e.strides.startsWith("uniforms.")&&this.uniforms.push({name:e.strides.replace("uniforms.",""),type:"u32",length:e.rank}))}declareVariable(e,t){if(e.usage==="internal")throw new Error("cannot use internal variable with declareVariable(). use registerInternalVariables() instead.");this.variables.push(e),this.appendVariableUniforms(e);let r=e.usage==="input"?"read":"read_write",i=e.usage==="atomicOutput"?"atomic<i32>":e.type.storage;return`@group(0) @binding(${t}) var<storage, ${r}> ${e.name}: array<${i}>;`}declareVariables(...e){return e.map(t=>this.declareVariable(t,this.variableIndex++)).join(`
`)}registerInternalVariable(e){if(e.usage!=="internal")throw new Error("cannot use input or output variable with registerInternalVariable(). use declareVariables() instead.");this.internalVariables.push(e),this.appendVariableUniforms(e)}registerInternalVariables(...e){return e.forEach(t=>this.registerInternalVariable(t)),this}registerUniform(e,t,r=1){return this.uniforms.push({name:e,type:t,length:r}),this}registerUniforms(e){return this.uniforms=this.uniforms.concat(e),this}uniformDeclaration(){if(this.uniforms.length===0)return"";let e=[];for(let{name:t,type:r,length:i}of this.uniforms)if(i&&i>4)r==="f16"?e.push(`@align(16) ${t}:array<mat2x4<${r}>, ${Math.ceil(i/8)}>`):e.push(`${t}:array<vec4<${r}>, ${Math.ceil(i/4)}>`);else{let n=i==null||i===1?r:`vec${i}<${r}>`;e.push(`${t}:${n}`)}return`
      struct Uniforms { ${e.join(", ")} };
      @group(0) @binding(${this.variableIndex}) var<uniform> uniforms: Uniforms;`}get additionalImplementations(){return this.uniformDeclaration()+this.variables.map(e=>e.impl()).join(`
`)+this.internalVariables.map(e=>e.impl()).join(`
`)}get variablesInfo(){if(this.uniforms.length===0)return;let e=t=>[12,10,1,6][["u32","f16","f32","i32"].indexOf(t)];return this.uniforms.map(t=>[e(t.type),t.length??1])}},bc=(e,t)=>new ku(e,t)}),Gt=q(()=>{"use strict";ae(),ue(),Re(),le(),Su=(e,t)=>{if(!e||e.length!==1)throw new Error("Transpose requires 1 input.");if(t.length!==0&&t.length!==e[0].dims.length)throw new Error(`perm size ${t.length} does not match input rank ${e[0].dims.length}`)},vn=(e,t)=>t.length!==0?t:[...new Array(e).keys()].reverse(),Iu=(e,t)=>R.sortBasedOnPerm(e,vn(e.length,t)),Tu=(e,t,r,i)=>{let n=`fn perm(i: ${i.type.indices}) -> ${r.type.indices} {
    var a: ${r.type.indices};`;for(let s=0;s<t;++s)n+=`a[${e[s]}]=i[${s}];`;return n+="return a;}"},Eu=(e,t)=>{let r=[],i=[];for(let n=0;n<e.length;++n)e[n]!==1&&r.push(e[n]),e[t[n]]!==1&&i.push(t[n]);return{newShape:r,newPerm:i}},zu=(e,t)=>{let r=0;for(let i=0;i<e.length;++i)if(t[e[i]]!==1){if(e[i]<r)return!1;r=e[i]}return!0},Xe=(e,t)=>{let r=e.dataType,i=e.dims.length,n=vn(i,t),s=Iu(e.dims,n),a=e.dims,u=s,l=i<2||zu(n,e.dims),d;if(l)return d=y=>{let _=N("input",r,a,4),k=Q("output",r,u,4);return`
  ${y.registerUniform("output_size","u32").declareVariables(_,k)}
  ${y.mainStart()}
    ${y.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    output[global_idx] = input[global_idx];
  }`},{name:"TransposeCopy",shaderCache:{inputDependencies:["type"]},getRunData:()=>{let y=R.size(s);return{outputs:[{dims:s,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(y/64/4)},programUniforms:[{type:12,data:Math.ceil(y/4)}]}},getShaderSource:d};let{newShape:h,newPerm:c}=Eu(e.dims,n),f=R.areEqual(c,[2,3,1]),b=R.areEqual(c,[3,1,2]);if(h.length===2||f||b){a=f?[h[0],h[1]*h[2]]:b?[h[0]*h[1],h[2]]:h,u=[a[1],a[0]];let y=16;return d=_=>{let k=N("a",r,a.length),$=Q("output",r,u.length);return`
  ${_.registerUniform("output_size","u32").declareVariables(k,$)}
  var<workgroup> tile : array<array<${$.type.value}, ${y+1}>, ${y}>;
  ${_.mainStart([y,y,1])}
    let stride = (uniforms.output_shape[1] - 1) / ${y} + 1;
    let workgroup_id_x = workgroup_index % stride;
    let workgroup_id_y = workgroup_index / stride;
    let input_col = workgroup_id_y * ${y}u + local_id.x;
    let input_row = workgroup_id_x * ${y}u + local_id.y;
    if (input_row < uniforms.a_shape[0] && input_col < uniforms.a_shape[1]) {
      tile[local_id.y][local_id.x] = ${k.getByIndices(`${k.type.indices}(input_row, input_col)`)};
    }
    workgroupBarrier();

    let output_col = workgroup_id_x * ${y}u + local_id.x;
    let output_row = workgroup_id_y * ${y}u + local_id.y;
    if (output_row < uniforms.output_shape[0] && output_col < uniforms.output_shape[1]) {
      ${$.setByIndices(`${$.type.indices}(output_row, output_col)`,"tile[local_id.x][local_id.y]")}
    }
  }`},{name:"TransposeShared",shaderCache:{inputDependencies:["type"]},getRunData:()=>{let _=R.size(s);return{outputs:[{dims:s,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(u[1]/y),y:Math.ceil(u[0]/y)},programUniforms:[{type:12,data:_},...te(a,u)]}},getShaderSource:d}}return d=y=>{let _=N("a",r,a.length),k=Q("output",r,u.length);return`
  ${y.registerUniform("output_size","u32").declareVariables(_,k)}

  ${Tu(n,i,_,k)}

  ${y.mainStart()}
    ${y.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let indices = ${k.offsetToIndices("global_idx")};
    let aIndices = perm(indices);

    ${k.setByOffset("global_idx",_.getByIndices("aIndices"))}
  }`},{name:"Transpose",shaderCache:{hint:`${t}`,inputDependencies:["rank"]},getRunData:()=>{let y=R.size(s);return{outputs:[{dims:s,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(y/64)},programUniforms:[{type:12,data:y},...te(a,u)]}},getShaderSource:d}},_c=(e,t)=>{Su(e.inputs,t.perm),e.compute(Xe(e.inputs[0],t.perm))},wc=e=>$e({perm:e.perm})}),Fy=q(()=>{"use strict";ae(),ue(),le(),Ba(),Gt(),Cu={max:"select(bestValue, candidate, candidate > bestValue)",min:"select(bestValue, candidate, candidate < bestValue)",mean:"bestValue + candidate",sum:"bestValue + candidate",prod:"bestValue * candidate",sumSquare:"bestValue + candidate * candidate",logSumExp:"bestValue + exp(candidate)",l1:"bestValue + abs(candidate)",l2:"bestValue + candidate * candidate",logSum:"bestValue + candidate"},Au={max:"select(bestValue, candidate, candidate > bestValue)",min:"select(bestValue, candidate, candidate < bestValue)",mean:"bestValue + candidate",sum:"bestValue + candidate",prod:"bestValue * candidate",sumSquare:"bestValue + candidate",logSumExp:"bestValue + candidate",l1:"bestValue + candidate",l2:"bestValue + candidate",logSum:"bestValue + candidate"},Ou={max:"_A[offset]",min:"_A[offset]",mean:"0",sum:"0",prod:"1",sumSquare:"0",logSumExp:"0",l1:"0",l2:"0",logSum:"0"},Bu={max:"bestValue",min:"bestValue",sum:"bestValue",prod:"bestValue",sumSquare:"bestValue",logSumExp:"log(bestValue)",l1:"bestValue",l2:"sqrt(bestValue)",logSum:"log(bestValue)"},Mu=(e,t)=>{let r=[];for(let i=t-e;i<t;++i)r.push(i);return r},Ru=(e,t)=>{let r=[],i=e.length;for(let s=0;s<i;s++)t.indexOf(s)===-1&&r.push(e[s]);let n=t.map(s=>e[s]);return[r,n]},Nu=(e,t)=>{let r=e.length+t.length,i=[],n=0;for(let s=0;s<r;s++)t.indexOf(s)===-1?i.push(e[n++]):i.push(1);return i},Du=(e,t)=>{for(let r=0;r<e.length;++r)if(e[e.length-r-1]!==t-1-r)return!1;return!0},Pu=(e,t)=>{let r=[];if(!Du(e,t)){for(let i=0;i<t;++i)e.indexOf(i)===-1&&r.push(i);e.forEach(i=>r.push(i))}return r},Uu=(e,t,r,i,n,s,a)=>{let u=r[0].dims,l=R.size(s),d=R.size(a),h=N("_A",r[0].dataType,u),c=Q("output",n,s),f=64;l===1&&(f=256);let b=`
          var<workgroup> aBestValues : array<f32, ${f}>;
       `,y=_=>`
        ${_.registerUniform("reduceSize","u32").declareVariables(h,c)}
        ${b}
        fn DIV_CEIL(a : u32, b : u32) -> u32 {
          return ((a - 1u) / b + 1u);
         }
         ${_.mainStart(f)}

          let outputIndex = global_idx / ${f};
          let offset = outputIndex * uniforms.reduceSize;

          var bestValue = f32(${Ou[i]});
          let Length = uniforms.reduceSize;
          for (var k = local_idx; k < Length; k = k + ${f}) {
           let candidate = f32(${h.getByOffset("offset + k")});
           bestValue = ${Cu[i]};
          }
          aBestValues[local_idx] = bestValue;
          workgroupBarrier();

         var reduceSize = min(Length, ${f}u);
         for (var currentSize = reduceSize / 2u; reduceSize > 1u;
             currentSize = reduceSize / 2u) {
           let interval = DIV_CEIL(reduceSize, 2u);
           if (local_idx < currentSize) {
            let candidate = aBestValues[local_idx + interval];
            bestValue = ${Au[i]};
            aBestValues[local_idx] = bestValue;
           }
           reduceSize = interval;
           workgroupBarrier();
         }

         if (local_idx == 0u) {
          ${c.setByOffset("outputIndex",`${i==="mean"?`${c.type.storage}(bestValue / f32(uniforms.reduceSize))`:`${c.type.storage}(${Bu[i]})`}`)};
         }
        }`;return{name:e,shaderCache:{hint:`${t};${f}`,inputDependencies:["type"]},getShaderSource:y,getRunData:()=>({outputs:[{dims:s,dataType:n}],dispatchGroup:{x:l},programUniforms:[{type:12,data:d}]})}},ot=(e,t,r,i)=>{let n=e.inputs.length===1?r:ua(e.inputs,r),s=n.axes;s.length===0&&!n.noopWithEmptyAxes&&(s=e.inputs[0].dims.map((b,y)=>y));let a=R.normalizeAxes(s,e.inputs[0].dims.length),u=a,l=e.inputs[0],d=Pu(u,e.inputs[0].dims.length);d.length>0&&(l=e.compute(Xe(e.inputs[0],d),{inputs:[0],outputs:[-1]})[0],u=Mu(u.length,l.dims.length));let[h,c]=Ru(l.dims,u),f=h;n.keepDims&&(f=Nu(h,a)),e.compute(Uu(t,n.cacheKey,[l],i,e.inputs[0].dataType,f,c),{inputs:[l]})},$c=(e,t)=>{ot(e,"ReduceMeanShared",t,"mean")},vc=(e,t)=>{ot(e,"ReduceL1Shared",t,"l1")},xc=(e,t)=>{ot(e,"ReduceL2Shared",t,"l2")},kc=(e,t)=>{ot(e,"ReduceLogSumExpShared",t,"logSumExp")},Sc=(e,t)=>{ot(e,"ReduceMaxShared",t,"max")},Ic=(e,t)=>{ot(e,"ReduceMinShared",t,"min")},Tc=(e,t)=>{ot(e,"ReduceProdShared",t,"prod")},Ec=(e,t)=>{ot(e,"ReduceSumShared",t,"sum")},zc=(e,t)=>{ot(e,"ReduceSumSquareShared",t,"sumSquare")},Cc=(e,t)=>{ot(e,"ReduceLogSumShared",t,"logSum")}}),Ba=q(()=>{"use strict";ae(),ue(),Re(),le(),Fy(),ut=e=>{if(!e||e.length===0||e.length>2)throw new Error("Reduce op requires 1 or 2 inputs.");if(e.length===2&&e[1].dims.length!==1)throw new Error("Invalid axes input dims.")},qu=e=>["","",`var value = ${e.getByIndices("input_indices")};`,""],ki=(e,t,r,i,n,s,a=!1,u=!1)=>{let l=[],d=r[0].dims,h=d.length,c=R.normalizeAxes(n,h),f=!u&&c.length===0;d.forEach((_,k)=>{f||c.indexOf(k)>=0?a&&l.push(1):l.push(_)});let b=l.length,y=R.size(l);return{name:e,shaderCache:t,getShaderSource:_=>{let k=[],$=N("_A",r[0].dataType,h),w=Q("output",s,b),I=i($,w,c),S=I[2];for(let T=0,C=0;T<h;T++)f||c.indexOf(T)>=0?(a&&C++,S=`for(var j${T}: u32 = 0; j${T} < ${d[T]}; j${T}++) {
                  ${I[2].includes("last_index")?`let last_index = j${T};`:""}
                  ${$.indicesSet("input_indices",T,`j${T}`)}
                  ${S}
                }`):(k.push(`${$.indicesSet("input_indices",T,w.indicesGet("output_indices",C))};`),C++);return`

        ${_.registerUniform("output_size","u32").declareVariables($,w)}

        ${_.mainStart()}
          ${_.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
          var input_indices: ${$.type.indices};
          let output_indices = ${w.offsetToIndices("global_idx")};

          ${k.join(`
`)}
          ${I[0]}       // init ops for reduce max/min
          ${I[1]}
          ${S}
          ${I[3]}
          ${I.length===4?w.setByOffset("global_idx","value"):I.slice(4).join(`
`)}
        }`},getRunData:()=>({outputs:[{dims:l,dataType:s}],dispatchGroup:{x:Math.ceil(y/64)},programUniforms:[{type:12,data:y},...te(d,l)]})}},ua=(e,t)=>{let r=[];return e[1].dims[0]>0&&e[1].getBigInt64Array().forEach(i=>r.push(Number(i))),$e({axes:r,keepDims:t.keepDims,noopWithEmptyAxes:t.noopWithEmptyAxes})},lt=(e,t,r,i)=>{let n=e.inputs,s=n.length===1?r:ua(n,r);e.compute(ki(t,{hint:s.cacheKey,inputDependencies:["rank"]},[n[0]],s.noopWithEmptyAxes&&s.axes.length===0?qu:i,s.axes,n[0].dataType,s.keepDims,s.noopWithEmptyAxes),{inputs:[0]})},Lu=(e,t)=>{ut(e.inputs),lt(e,"ReduceLogSum",t,(r,i)=>[`var value = ${i.type.storage}(0);`,"",`value += ${r.getByIndices("input_indices")};`,"value = log(value);"])},Wu=(e,t)=>{ut(e.inputs),lt(e,"ReduceL1",t,(r,i)=>[`var value = ${i.type.storage}(0);`,"",`value += abs(${r.getByIndices("input_indices")});`,""])},Vu=(e,t)=>{ut(e.inputs),lt(e,"ReduceL2",t,(r,i)=>[`var t = ${i.type.value}(0); var value = ${i.type.value}(0);`,"",`t = ${r.getByIndices("input_indices")}; value += (t * t);`,"value = sqrt(value);"])},Gu=(e,t)=>{ut(e.inputs),lt(e,"ReduceLogSumExp",t,(r,i)=>[`var value = ${i.type.storage}(0);`,"",`value += exp(${r.getByIndices("input_indices")});`,"value = log(value);"])},Hu=(e,t)=>{ut(e.inputs),lt(e,"ReduceMax",t,(r,i,n)=>{let s=[];for(let a=0;a<r.rank;a++)(n.indexOf(a)>=0||n.length===0)&&s.push(r.indicesSet("input_indices",a,0));return[`${s.join(`
`)}`,`var value = ${r.getByIndices("input_indices")};`,`value = max(value, ${r.getByIndices("input_indices")});`,""]})},Fu=(e,t)=>{ut(e.inputs),lt(e,"ReduceMean",t,(r,i,n)=>{let s=1;for(let a=0;a<r.rank;a++)(n.indexOf(a)>=0||n.length===0)&&(s*=e.inputs[0].dims[a]);return["var sum = f32(0);","",`sum += f32(${r.getByIndices("input_indices")});`,`let value = ${i.type.value}(sum / ${s});`]})},ju=(e,t)=>{ut(e.inputs),lt(e,"ReduceMin",t,(r,i,n)=>{let s=[];for(let a=0;a<r.rank;a++)(n.indexOf(a)>=0||n.length===0)&&s.push(`input_indices[${a}] = 0;`);return[`${s.join(`
`)}`,`var value = ${r.getByIndices("input_indices")};`,`value = min(value, ${r.getByIndices("input_indices")});`,""]})},Ku=(e,t)=>{ut(e.inputs),lt(e,"ReduceProd",t,(r,i)=>[`var value = ${i.type.storage}(1);`,"",`value *= ${r.getByIndices("input_indices")};`,""])},Zu=(e,t)=>{ut(e.inputs),lt(e,"ReduceSum",t,(r,i)=>[`var value = ${i.type.storage}(0);`,"",`value += ${r.getByIndices("input_indices")};`,""])},Yu=(e,t)=>{ut(e.inputs),lt(e,"ReduceSumSquare",t,(r,i)=>[`var t = ${i.type.value}(0); var value = ${i.type.value}(0);`,"",`t = ${r.getByIndices("input_indices")}; value += t * t;`,""])},dt=(e,t,r)=>{if(t.length===0)return r;let i=1,n=1;for(let s=0;s<t.length;s++)t.indexOf(s)===-1?i*=e[s]:n*=e[s];return n<32&&i>1024},Ac=(e,t)=>{dt(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Fu(e,t):$c(e,t)},Oc=(e,t)=>{dt(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Wu(e,t):vc(e,t)},Bc=(e,t)=>{dt(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Vu(e,t):xc(e,t)},Mc=(e,t)=>{dt(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Gu(e,t):kc(e,t)},Rc=(e,t)=>{dt(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Hu(e,t):Sc(e,t)},Nc=(e,t)=>{dt(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?ju(e,t):Ic(e,t)},Dc=(e,t)=>{dt(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Ku(e,t):Tc(e,t)},Pc=(e,t)=>{dt(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Zu(e,t):Ec(e,t)},Uc=(e,t)=>{dt(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Yu(e,t):zc(e,t)},qc=(e,t)=>{dt(e.inputs[0].dims,t.axes,t.noopWithEmptyAxes)?Lu(e,t):Cc(e,t)}}),jy=q(()=>{"use strict";ae(),Re(),Ba(),xn=e=>{if(!e||e.length===0||e.length>2)throw new Error("ArgMinMaxOp op requires 1 or 2 inputs.");if(e[0].dataType!==1)throw new Error("Invalid input type.")},Lc=(e,t)=>{xn(e.inputs);let r=(i,n,s)=>{let a=[];for(let u=0;u<i.rank;u++)(s.indexOf(u)>=0||s.length===0)&&a.push(`input_indices[${u}] = 0;`);return[`${a.join(`
`)}`,`var value = ${i.getByIndices("input_indices")};
var best_index : i32 = 0;`,`if (${i.getByIndices("input_indices")} ${t.selectLastIndex>0?"<=":"<"} value) {
         value = ${i.getByIndices("input_indices")};
         best_index = i32(last_index);
       }`,"",n.setByOffset("global_idx","best_index")]};e.compute(ki("ArgMin",{hint:t.cacheKey,inputDependencies:["rank"]},[e.inputs[0]],r,[t.axis],7,t.keepDims),{inputs:[0]})},Wc=(e,t)=>{xn(e.inputs);let r=(i,n,s)=>{let a=[];for(let u=0;u<i.rank;u++)(s.indexOf(u)>=0||s.length===0)&&a.push(`input_indices[${u}] = 0;`);return[`${a.join(`
`)}`,`var value = ${i.getByIndices("input_indices")};
var best_index : i32 = 0;`,`if (${i.getByIndices("input_indices")} ${t.selectLastIndex>0?">=":">"} value) {
         value = ${i.getByIndices("input_indices")};
         best_index = i32(last_index);
       }`,"",n.setByOffset("global_idx","best_index")]};e.compute(ki("argMax",{hint:t.cacheKey,inputDependencies:["rank"]},[e.inputs[0]],r,[t.axis],7,t.keepDims),{inputs:[0]})},la=e=>$e(e)}),Ma=q(()=>{"use strict";ae(),ue(),Aa(),le(),Xu=(e,t)=>{let r=e[0],i=e[1],n=e[2],s=e[3],a=e[4],u=e[5];if(a&&u)throw new Error("Attention cannot have both past and attention_bias");if(r.dims.length!==3)throw new Error('Input "input" must have 3 dimensions');let l=r.dims[0],d=r.dims[1],h=r.dims[2];if(n.dims.length!==1)throw new Error('Input "bias" is expected to have 1 dimensions');if(i.dims.length!==2)throw new Error('Input "weights" is expected to have 2 dimensions');if(i.dims[0]!==h)throw new Error("Input 1 dimension 0 should have same length as dimension 2 of input 0");if(n.dims[0]!==i.dims[1])throw new Error('Input "bias" dimension 0 should have same length as dimension 1 of input "weights"');let c=n.dims[0]/3,f=c,b=f;if(t.qkvHiddenSizes.length>0){if(t.qkvHiddenSizes.length!==3)throw new Error("qkv_hidden_sizes attribute should have 3 elements");for(let I of t.qkvHiddenSizes)if(I%t.numHeads!==0)throw new Error("qkv_hidden_sizes should be divisible by num_heads");c=t.qkvHiddenSizes[0],f=t.qkvHiddenSizes[1],b=t.qkvHiddenSizes[2]}let y=d;if(c!==f)throw new Error("qkv_hidden_sizes first element should be same as the second");if(n.dims[0]!==c+f+b)throw new Error('Input "bias" dimension 0 should have same length as sum of Q/K/V hidden sizes');let _=0;if(a){if(f!==b)throw new Error('Input "past" expect k_hidden_size == v_hidden_size');if(a.dims.length!==5)throw new Error('Input "past" must have 5 dimensions');if(a.dims[0]!==2)throw new Error('Input "past" first dimension must be 2');if(a.dims[1]!==l)throw new Error('Input "past" second dimension must be batch_size');if(a.dims[2]!==t.numHeads)throw new Error('Input "past" third dimension must be num_heads');if(a.dims[4]!==f/t.numHeads)throw new Error('Input "past" fifth dimension must be k_hidden_size / num_heads');t.pastPresentShareBuffer||(_=a.dims[3])}let k=y+_,$=-1,w=0;if(s)throw new Error("Mask not supported");if(a)throw new Error("past is not supported");if(u){if(u.dims.length!==4)throw new Error('Input "attention_bias" must have 4 dimensions');if(u.dims[0]!==l||u.dims[1]!==t.numHeads||u.dims[2]!==d||u.dims[3]!==k)throw new Error('Expect "attention_bias" shape (batch_size, num_heads, sequence_length, total_sequence_length)')}return{batchSize:l,sequenceLength:d,pastSequenceLength:_,kvSequenceLength:y,totalSequenceLength:k,maxSequenceLength:$,inputHiddenSize:h,hiddenSize:c,vHiddenSize:b,headSize:Math.floor(c/t.numHeads),vHeadSize:Math.floor(b/t.numHeads),numHeads:t.numHeads,isUnidirectional:!1,pastPresentShareBuffer:!1,maskFilterValue:t.maskFilterValue,maskType:w,scale:t.scale,broadcastResPosBias:!1,passPastInKv:!1,qkvFormat:1}},pi=(e,t,r)=>t&&e?`
      let total_sequence_length_input = u32(${t.getByOffset("0")});
      let present_sequence_length = max(total_sequence_length_input, uniforms.past_sequence_length);
      let is_subsequent_prompt: bool = sequence_length > 1 && sequence_length != total_sequence_length_input;
      let is_first_prompt: bool = is_subsequent_prompt == false && sequence_length == total_sequence_length_input;
      total_sequence_length = u32(${e?.getByOffset("batchIdx")}) + 1;
      var past_sequence_length: u32 = 0;
      if (is_first_prompt == false) {
        past_sequence_length = total_sequence_length - sequence_length;
      }
       `:`
    ${r?"let past_sequence_length = uniforms.past_sequence_length":""};
    let present_sequence_length = total_sequence_length;
    `,Qu=(e,t,r,i,n,s,a,u)=>{let l=Me(a?1:s),d=64,h=s/l;h<d&&(d=32);let c=Math.ceil(s/l/d),f=[{type:12,data:t},{type:12,data:r},{type:12,data:i},{type:12,data:n},{type:12,data:h},{type:12,data:c}],b=We(e.dataType,l),y=Le(1,l),_=["type"];a&&_.push("type"),u&&_.push("type");let k=$=>{let w=Q("x",e.dataType,e.dims,l),I=[w],S=a?N("seq_lens",a.dataType,a.dims):void 0;S&&I.push(S);let T=u?N("total_sequence_length_input",u.dataType,u.dims):void 0;T&&I.push(T);let C=Le(e.dataType),A=[{name:"batch_size",type:"u32"},{name:"num_heads",type:"u32"},{name:"past_sequence_length",type:"u32"},{name:"sequence_length",type:"u32"},{name:"total_sequence_length",type:"u32"},{name:"elements_per_thread",type:"u32"}];return`
  var<workgroup> thread_max: array<f32, ${d}>;
  var<workgroup> thread_sum: array<f32, ${d}>;
  ${$.registerUniforms(A).declareVariables(...I)}
  ${$.mainStart([d,1,1])}
    let batchIdx = workgroup_id.z / uniforms.num_heads;
    let headIdx = workgroup_id.z % uniforms.num_heads;
    let sequence_length = uniforms.sequence_length;
    var total_sequence_length = uniforms.total_sequence_length;
    ${pi(S,T,!1)}
    let local_offset = local_idx * uniforms.elements_per_thread;
    let offset = (global_idx / ${d}) * uniforms.total_sequence_length + local_offset;
    let seq_causal_length = ${a?"u32(past_sequence_length + workgroup_id.y + 1)":"total_sequence_length"};
    var thread_max_vector = ${y}(-3.4028234663852886e+38f);
    for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
      thread_max_vector = max(${y}(x[offset + i]), thread_max_vector);
    }
    thread_max[local_idx] = ${(()=>{switch(l){case 1:return"thread_max_vector";case 2:return"max(thread_max_vector.x, thread_max_vector.y)";case 4:return"max(max(thread_max_vector.x, thread_max_vector.y), max(thread_max_vector.z, thread_max_vector.w))";default:throw new Error(`Unsupported components: ${l}`)}})()};
    workgroupBarrier();

    var max_value =  f32(-3.4028234663852886e+38f);
    for (var i = 0u; i < ${d}; i++) {
      max_value = max(thread_max[i], max_value);
    }

    var sum_vector = ${y}(0);
    for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
      sum_vector += exp(${y}(x[offset + i]) - max_value);
    }
    thread_sum[local_idx] = ${(()=>{switch(l){case 1:return"sum_vector";case 2:return"sum_vector.x + sum_vector.y";case 4:return"sum_vector.x + sum_vector.y + sum_vector.z + sum_vector.w";default:throw new Error(`Unsupported components: ${l}`)}})()};
    workgroupBarrier();

    var sum: f32 = 0;
    for (var i = 0u; i < ${d}; i++) {
      sum += thread_sum[i];
    }

    if (sum == 0) {
      for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
        x[offset + i] = ${w.type.value}(${C}(1.0) / ${C}(seq_causal_length));
      }
    } else {
      for (var i: u32 = 0; i < uniforms.elements_per_thread && i + local_offset < seq_causal_length; i++) {
        var f32input = ${y}(x[offset + i]);
        x[offset + i] = ${w.type.value}(exp(f32input - max_value) / sum);
      }
    }
      ${a?`
        for (var total_seq_id: u32 = seq_causal_length; total_seq_id + local_offset < uniforms.total_sequence_length; total_seq_id++) {
          x[offset + total_seq_id] = ${w.type.value}(${C}(0));
        }`:""};
  }`};return{name:"AttentionProbsSoftmax",shaderCache:{hint:`${d};${b};${l}`,inputDependencies:_},getShaderSource:k,getRunData:()=>({outputs:[],dispatchGroup:{x:1,y:n,z:t*r},programUniforms:f})}},Ju=(e,t,r,i,n,s,a,u,l)=>{let d=a+s.kvSequenceLength,h=[s.batchSize,s.numHeads,s.sequenceLength,d],c=e>1&&i,f=s.kvNumHeads?s.kvNumHeads:s.numHeads,b=c?[s.batchSize,f,d,s.headSize]:void 0,y=s.nReps?s.nReps:1,_=s.scale===0?1/Math.sqrt(s.headSize):s.scale,k=Me(s.headSize),$=s.headSize/k,w=12,I={x:Math.ceil(d/w),y:Math.ceil(s.sequenceLength/w),z:s.batchSize*s.numHeads},S=[{type:12,data:s.sequenceLength},{type:12,data:$},{type:12,data:d},{type:12,data:s.numHeads},{type:12,data:s.headSize},{type:1,data:_},{type:12,data:a},{type:12,data:s.kvSequenceLength},{type:12,data:y}],T=c&&i&&R.size(i.dims)>0,C=["type","type"];T&&C.push("type"),n&&C.push("type"),u&&C.push("type"),l&&C.push("type");let A=[{dims:h,dataType:t.dataType,gpuDataType:0}];c&&A.push({dims:b,dataType:t.dataType,gpuDataType:0});let x=P=>{let V=N("q",t.dataType,t.dims,k),K=N("key",r.dataType,r.dims,k),H=[V,K];if(T){let X=N("past_key",i.dataType,i.dims,k);H.push(X)}n&&H.push(N("attention_bias",n.dataType,n.dims));let j=u?N("seq_lens",u.dataType,u.dims):void 0;j&&H.push(j);let de=l?N("total_sequence_length_input",l.dataType,l.dims):void 0;de&&H.push(de);let O=Q("output",t.dataType,h),L=[O];c&&L.push(Q("present_key",t.dataType,b,k));let ne=Le(1,k),re=[{name:"M",type:"u32"},{name:"K",type:"u32"},{name:"N",type:"u32"},{name:"num_heads",type:"u32"},{name:"head_size",type:"u32"},{name:"alpha",type:"f32"},{name:"past_sequence_length",type:"u32"},{name:"kv_sequence_length",type:"u32"},{name:"n_reps",type:"u32"}];return`
  const TILE_SIZE = ${w}u;

  var<workgroup> tileQ: array<${V.type.storage}, ${w*w}>;
  var<workgroup> tileK: array<${V.type.storage}, ${w*w}>;
  ${P.registerUniforms(re).declareVariables(...H,...L)}
  ${P.mainStart([w,w,1])}
    // x holds the N and y holds the M
    let headIdx = workgroup_id.z % uniforms.num_heads;
    let kvHeadIdx = ${y===1?"headIdx":"headIdx / uniforms.n_reps"};
    let kv_num_heads = ${y===1?"uniforms.num_heads":"uniforms.num_heads / uniforms.n_reps"};
    let batchIdx = workgroup_id.z / uniforms.num_heads;
    let m = workgroup_id.y * TILE_SIZE;
    let n = workgroup_id.x * TILE_SIZE;
    let sequence_length = uniforms.M;
    var total_sequence_length = uniforms.N;
    ${pi(j,de,!0)}
    let absKvHeadIdx = batchIdx * kv_num_heads + kvHeadIdx;
    let qOffset = workgroup_id.z * uniforms.M * uniforms.K + m * uniforms.K;
    ${T&&c?"let pastKeyOffset = absKvHeadIdx * uniforms.past_sequence_length * uniforms.K;":""};
    let kOffset = absKvHeadIdx * uniforms.kv_sequence_length * uniforms.K;
    ${c?"let presentKeyOffset = absKvHeadIdx * uniforms.N * uniforms.K;":""}
    var value = ${ne}(0);
    for (var w: u32 = 0u; w < uniforms.K; w += TILE_SIZE) {
      if (global_id.y < uniforms.M && w + local_id.x < uniforms.K) {
        tileQ[TILE_SIZE * local_id.y + local_id.x] = q[qOffset + local_id.y * uniforms.K + w + local_id.x];
      }
      if (n + local_id.y < uniforms.N && w + local_id.x < uniforms.K) {
        var idx = TILE_SIZE * local_id.y + local_id.x;
      ${T&&c?`
              if (n + local_id.y < past_sequence_length) {
                tileK[idx] = past_key[pastKeyOffset + (n + local_id.y) * uniforms.K + w + local_id.x];
              } else if (n + local_id.y - past_sequence_length < uniforms.kv_sequence_length) {
                tileK[idx] = key[kOffset + (n + local_id.y - past_sequence_length) * uniforms.K + w + local_id.x];
              }`:`
          if (n + local_id.y < uniforms.kv_sequence_length) {
            tileK[idx] = key[kOffset + (n + local_id.y) * uniforms.K + w + local_id.x];
          }`}
      ${c?`if (n + local_id.y < present_sequence_length) {
        present_key[presentKeyOffset + (n + local_id.y) * uniforms.K + w + local_id.x] = tileK[idx];
      }`:""}
      }
      workgroupBarrier();

      for (var k: u32 = 0u; k < TILE_SIZE && w+k < uniforms.K; k++) {
          value += ${ne}(tileQ[TILE_SIZE * local_id.y + k] * tileK[TILE_SIZE * local_id.x + k]);
      }

      workgroupBarrier();
    }

    if (global_id.y < uniforms.M && global_id.x < total_sequence_length) {
      let headOffset = workgroup_id.z * uniforms.M * uniforms.N;
      let outputIdx = headOffset + global_id.y * uniforms.N + global_id.x;
      var sum: f32 = ${(()=>{switch(k){case 1:return"value";case 2:return"value.x + value.y";case 4:return"value.x + value.y + value.z + value.w";default:throw new Error(`Unsupported components: ${k}`)}})()};
        output[outputIdx] = ${O.type.value} (sum * uniforms.alpha) + ${n?"attention_bias[outputIdx]":"0.0"};
    }
  }`};return{name:"AttentionProbs",shaderCache:{hint:`${k};${n!==void 0};${i!==void 0};${e}`,inputDependencies:C},getRunData:()=>({outputs:A,dispatchGroup:I,programUniforms:S}),getShaderSource:x}},el=(e,t,r,i,n,s,a=void 0,u=void 0)=>{let l=s+n.kvSequenceLength,d=n.nReps?n.nReps:1,h=n.vHiddenSize*d,c=e>1&&i,f=n.kvNumHeads?n.kvNumHeads:n.numHeads,b=c?[n.batchSize,f,l,n.headSize]:void 0,y=[n.batchSize,n.sequenceLength,h],_=12,k={x:Math.ceil(n.vHeadSize/_),y:Math.ceil(n.sequenceLength/_),z:n.batchSize*n.numHeads},$=[{type:12,data:n.sequenceLength},{type:12,data:l},{type:12,data:n.vHeadSize},{type:12,data:n.numHeads},{type:12,data:n.headSize},{type:12,data:h},{type:12,data:s},{type:12,data:n.kvSequenceLength},{type:12,data:d}],w=c&&i&&R.size(i.dims)>0,I=["type","type"];w&&I.push("type"),a&&I.push("type"),u&&I.push("type");let S=[{dims:y,dataType:t.dataType,gpuDataType:0}];c&&S.push({dims:b,dataType:t.dataType,gpuDataType:0});let T=C=>{let A=N("probs",t.dataType,t.dims),x=N("v",r.dataType,r.dims),P=[A,x];w&&P.push(N("past_value",i.dataType,i.dims));let V=a?N("seq_lens",a.dataType,a.dims):void 0;a&&P.push(V);let K=u?N("total_sequence_length_input",u.dataType,u.dims):void 0;u&&P.push(K);let H=[Q("output",t.dataType,y)];c&&H.push(Q("present_value",t.dataType,b));let j=[{name:"M",type:"u32"},{name:"K",type:"u32"},{name:"N",type:"u32"},{name:"num_heads",type:"u32"},{name:"head_size",type:"u32"},{name:"v_hidden_size",type:"u32"},{name:"past_sequence_length",type:"u32"},{name:"kv_sequence_length",type:"u32"},{name:"n_reps",type:"u32"}];return`
  const TILE_SIZE = ${_}u;
  var<workgroup> tileQ: array<${A.type.value}, ${_*_}>;
  var<workgroup> tileV: array<${A.type.value}, ${_*_}>;
  ${C.registerUniforms(j).declareVariables(...P,...H)}
  ${C.mainStart([_,_,1])}
   let headIdx = workgroup_id.z % uniforms.num_heads;
   let batchIdx = workgroup_id.z / uniforms.num_heads;
   let kvHeadIdx = ${d===1?"headIdx":"headIdx / uniforms.n_reps"};
   let kv_num_heads = ${d===1?"uniforms.num_heads":"uniforms.num_heads / uniforms.n_reps"};
   let m = global_id.y;
   let n = global_id.x;
   let sequence_length = uniforms.M;
   var total_sequence_length = uniforms.K;
   ${pi(V,K,!0)}
   let offsetA = workgroup_id.z * uniforms.M * uniforms.K + m * uniforms.K;
   let absKvHeadIdx = batchIdx * kv_num_heads + kvHeadIdx; // kvHeadIdx is relative to the batch
   ${w&&c?"let pastValueOffset = absKvHeadIdx * uniforms.N * uniforms.past_sequence_length + n;":""};
   let vOffset = absKvHeadIdx * uniforms.N * uniforms.kv_sequence_length + n;
   ${c?"let presentValueOffset = absKvHeadIdx * uniforms.N * uniforms.K + n;":""}
   var value = ${A.type.storage}(0);
   for (var w: u32 = 0u; w < uniforms.K; w += TILE_SIZE) {
      if (m < uniforms.M && w + local_id.x < uniforms.K) {
        tileQ[TILE_SIZE * local_id.y + local_id.x] = probs[offsetA + w + local_id.x];
      }
      if (n < uniforms.N && w + local_id.y < uniforms.K) {
        var idx = TILE_SIZE * local_id.y + local_id.x;
        ${w&&c?`
        if (w + local_id.y < past_sequence_length) {
          tileV[idx] = past_value[pastValueOffset + (w + local_id.y) * uniforms.N];
        } else if (w + local_id.y - past_sequence_length < uniforms.kv_sequence_length) {
          tileV[idx] = v[vOffset + (w + local_id.y - past_sequence_length) * uniforms.N];
        }
      `:`
            if (w + local_id.y < uniforms.kv_sequence_length) {
              tileV[idx] = v[vOffset + (w + local_id.y) * uniforms.N];
            }`}
        ${c?`
            if (w + local_id.y < present_sequence_length) {
          present_value[presentValueOffset + (w + local_id.y) * uniforms.N] = tileV[idx];
        }`:""}
      }
     workgroupBarrier();
     for (var k: u32 = 0u; k < TILE_SIZE && w+k < total_sequence_length; k++) {
       value += tileQ[TILE_SIZE * local_id.y + k] * tileV[TILE_SIZE * k + local_id.x];
     }
     workgroupBarrier();
   }

   // we need to transpose output from BNSH_v to BSND_v
   if (m < uniforms.M && n < uniforms.N) {
     let outputIdx = batchIdx * uniforms.M * uniforms.v_hidden_size + m * uniforms.v_hidden_size
       + headIdx * uniforms.N + n;
     output[outputIdx] = value;
   }
  }`};return{name:"AttentionScore",shaderCache:{hint:`${i!==void 0};${e}`,inputDependencies:I},getRunData:()=>({outputs:S,dispatchGroup:k,programUniforms:$}),getShaderSource:T}},Lr=(e,t,r,i,n,s,a,u,l,d,h=void 0,c=void 0)=>{let f=Math.min(e.outputCount,1+(a?1:0)+(u?1:0)),b=f>1?a:void 0,y=f>1?u:void 0,_=f>1?d.pastSequenceLength:0,k=_+d.kvSequenceLength,$=l&&R.size(l.dims)>0?l:void 0,w=[t,r];b&&R.size(b.dims)>0&&w.push(b),$&&w.push($),h&&w.push(h),c&&w.push(c);let I=e.compute(Ju(f,t,r,b,$,d,_,h,c),{inputs:w,outputs:f>1?[-1,1]:[-1]})[0];e.compute(Qu(I,d.batchSize,d.numHeads,_,d.sequenceLength,k,h,c),{inputs:h&&c?[I,h,c]:[I],outputs:[]});let S=[I,i];y&&R.size(y.dims)>0&&S.push(y),h&&S.push(h),c&&S.push(c),e.compute(el(f,I,i,y,d,_,h,c),{inputs:S,outputs:f>1?[0,2]:[0]})},tl=(e,t)=>{let r=[t.batchSize,t.numHeads,t.sequenceLength,t.headSize],i=t.sequenceLength,n=t.inputHiddenSize,s=t.headSize,a=12,u={x:Math.ceil(t.headSize/a),y:Math.ceil(t.sequenceLength/a),z:t.batchSize*t.numHeads},l=[e.inputs[0],e.inputs[1],e.inputs[2]],d=[{type:12,data:i},{type:12,data:n},{type:12,data:s},{type:12,data:t.numHeads},{type:12,data:t.headSize},{type:12,data:t.hiddenSize},{type:12,data:t.hiddenSize+t.hiddenSize+t.vHiddenSize}],h=c=>{let f=Q("output_q",l[0].dataType,r),b=Q("output_k",l[0].dataType,r),y=Q("output_v",l[0].dataType,r),_=N("input",l[0].dataType,l[0].dims),k=N("weight",l[1].dataType,l[1].dims),$=N("bias",l[2].dataType,l[2].dims),w=_.type.storage,I=[{name:"M",type:"u32"},{name:"K",type:"u32"},{name:"N",type:"u32"},{name:"num_heads",type:"u32"},{name:"head_size",type:"u32"},{name:"hidden_size",type:"u32"},{name:"ldb",type:"u32"}];return`
  const TILE_SIZE = ${a}u;
  var<workgroup> tileInput: array<${w}, ${a*a}>;
  var<workgroup> tileWeightQ: array<${w}, ${a*a}>;
  var<workgroup> tileWeightK: array<${w}, ${a*a}>;
  var<workgroup> tileWeightV: array<${w}, ${a*a}>;
  ${c.registerUniforms(I).declareVariables(_,k,$,f,b,y)}
  ${c.mainStart([a,a,1])}
    let batchIndex = workgroup_id.z / uniforms.num_heads;
    let headNumber = workgroup_id.z % uniforms.num_heads;
    let m = global_id.y;
    let n = global_id.x;

    let inputOffset = batchIndex * (uniforms.M * uniforms.K) + m * uniforms.K;
    let biasOffsetQ = headNumber * uniforms.head_size;
    let biasOffsetK = uniforms.hidden_size + biasOffsetQ;
    let biasOffsetV = uniforms.hidden_size + biasOffsetK;

    var valueQ = ${w}(0);
    var valueK = ${w}(0);
    var valueV = ${w}(0);
    for (var w: u32 = 0u; w < uniforms.K; w += TILE_SIZE) {
      if (m < uniforms.M && w + local_id.x < uniforms.K) {
        tileInput[TILE_SIZE * local_id.y + local_id.x] = input[inputOffset + w + local_id.x];
      }
      if (n < uniforms.N && w + local_id.y < uniforms.K) {
        let offset = n + (w + local_id.y) * uniforms.ldb;
        tileWeightQ[TILE_SIZE * local_id.y + local_id.x] = weight[biasOffsetQ + offset];
        tileWeightK[TILE_SIZE * local_id.y + local_id.x] = weight[biasOffsetK + offset];
        tileWeightV[TILE_SIZE * local_id.y + local_id.x] = weight[biasOffsetV + offset];
      }
      workgroupBarrier();
      for (var k: u32 = 0u; k<TILE_SIZE && w+k < uniforms.K; k++) {
        let inputTileOffset = TILE_SIZE * local_id.y + k;
        let weightTileOffset = TILE_SIZE * k + local_id.x;
        valueQ += tileInput[inputTileOffset] * tileWeightQ[weightTileOffset];
        valueK += tileInput[inputTileOffset] * tileWeightK[weightTileOffset];
        valueV += tileInput[inputTileOffset] * tileWeightV[weightTileOffset];
      }

      workgroupBarrier();
    }

    let headOffset = (m * uniforms.N + n) % uniforms.head_size;
    valueQ += bias[headOffset + biasOffsetQ];
    valueK += bias[headOffset + biasOffsetK];
    valueV += bias[headOffset + biasOffsetV];

    let offset = workgroup_id.z * uniforms.M * uniforms.N;
    if (m < uniforms.M && n < uniforms.N) {
      let outputIdx = offset + m * uniforms.N + n;
      output_q[outputIdx] = valueQ;
      output_k[outputIdx] = valueK;
      output_v[outputIdx] = valueV;
    }
  }`};return e.compute({name:"AttentionPrepare",shaderCache:{inputDependencies:["type","type","type"]},getRunData:()=>({outputs:[{dims:r,dataType:e.inputs[0].dataType,gpuDataType:0},{dims:r,dataType:e.inputs[0].dataType,gpuDataType:0},{dims:r,dataType:e.inputs[0].dataType,gpuDataType:0}],dispatchGroup:u,programUniforms:d}),getShaderSource:h},{inputs:l,outputs:[-1,-1,-1]})},Vc=(e,t)=>{let r=Xu(e.inputs,t),[i,n,s]=tl(e,r);return Lr(e,i,n,s,e.inputs[4],void 0,void 0,void 0,e.inputs[5],r)}}),Ky=q(()=>{"use strict";rt(),ae(),ue(),Re(),le(),rl=(e,t)=>{if(!e||e.length!==5)throw new Error("BatchNormalization requires 5 inputs");let r=(i,n,s)=>{let a=n.length;if(a!==i.length)throw new Error(`${s}: num dimensions != ${a}`);n.forEach((u,l)=>{if(u!==i[l])throw new Error(`${s}: dim[${l}] do not match`)})};if(e[0].dims.length>1){let i=t.format==="NHWC"?t.spatial?e[0].dims.slice(-1):e[0].dims.slice(-1).concat(e[0].dims.slice(1,e[0].dims.length-1)):e[0].dims.slice(1,t.spatial?2:void 0);r(e[1].dims,i,"Invalid input scale"),r(e[2].dims,i,"Invalid input B"),r(e[3].dims,i,"Invalid input mean"),r(e[4].dims,i,"Invalid input var")}else r(e[1].dims,[1],"Invalid input scale"),r(e[2].dims,[1],"Invalid input B"),r(e[3].dims,[1],"Invalid input mean"),r(e[4].dims,[1],"Invalid input var")},il=(e,t)=>{let{epsilon:r,spatial:i,format:n}=t,s=e[0].dims,a=i?Me(s[s.length-1]):1,u=n==="NHWC"&&s.length>1?a:1,l=R.size(s)/a,d=i,h=d?s.length:s,c=N("x",e[0].dataType,e[0].dims,a),f=N("scale",e[1].dataType,e[1].dims,u),b=N("bias",e[2].dataType,e[2].dims,u),y=N("inputMean",e[3].dataType,e[3].dims,u),_=N("inputVar",e[4].dataType,e[4].dims,u),k=Q("y",e[0].dataType,h,a),$=()=>{let I="";if(i)I=`let cOffset = ${s.length===1?"0u":n==="NHWC"?`outputIndices[${s.length-1}] / ${a}`:"outputIndices[1]"};`;else if(n==="NCHW")I=`
            ${k.indicesSet("outputIndices","0","0")}
            let cOffset = ${k.indicesToOffset("outputIndices")};`;else{I=`var cIndices = ${f.type.indices}(0);
                       cIndices[0] = outputIndices[${s.length-1}];`;for(let S=1;S<f.rank;S++)I+=`cIndices[${S}] = outputIndices[${S}];`;I+=`let cOffset = ${f.indicesToOffset("cIndices")};`}return I},w=I=>`
  const epsilon = ${r};
  ${I.registerUniform("outputSize","u32").declareVariables(c,f,b,y,_,k)}
  ${I.mainStart()}
  ${I.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
    var outputIndices = ${k.offsetToIndices(`global_idx * ${a}`)};
    ${$()}
    let scale = ${f.getByOffset("cOffset")};
    let bias = ${b.getByOffset("cOffset")};
    let inputMean = ${y.getByOffset("cOffset")};
    let inputVar = ${_.getByOffset("cOffset")};
    let x = ${c.getByOffset("global_idx")};
    let value = (x - inputMean) * inverseSqrt(inputVar + epsilon) * scale + bias;
    ${k.setByOffset("global_idx","value")}
  }`;return{name:"BatchNormalization",shaderCache:{hint:`${t.epsilon}_${t.format}_${i}_${a}`,inputDependencies:d?["rank","type","type","type","type"]:void 0},getShaderSource:w,getRunData:()=>({outputs:[{dims:e[0].dims,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:d?[{type:12,data:l},...te(s)]:[{type:12,data:l}]})}},nl=e=>$e(e),Gc=(e,t)=>{let{inputs:r,outputCount:i}=e,n=nl({...t,outputCount:i});if(Oe.webgpu.validateInputContent&&rl(r,n),t.trainingMode)throw new Error("BatchNormalization trainingMode is not supported yet.");e.compute(il(r,n))}}),Zy=q(()=>{"use strict";ue(),le(),al=e=>{if(e[0].dims.length!==3)throw new Error("input should have 3 dimensions");if(![320,640,1280].includes(e[0].dims[2]))throw new Error("number of channels should be 320, 640 or 1280");if(e[1].dims.length!==1)throw new Error("bias is expected to have 1 dimensions");if(e[0].dims[2]!==e[1].dims[0])throw new Error("last dimension of input and bias are not the same")},sl=e=>{let t=e[0].dims,r=e[0].dims[2],i=R.size(t)/4,n=e[0].dataType,s=N("input",n,t,4),a=N("bias",n,[r],4),u=N("residual",n,t,4),l=Q("output",n,t,4);return{name:"BiasAdd",getRunData:()=>({outputs:[{dims:t,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(i/64)}}),getShaderSource:d=>`
  const channels = ${r}u / 4;
  ${d.declareVariables(s,a,u,l)}

  ${d.mainStart()}
    ${d.guardAgainstOutOfBoundsWorkgroupSizes(i)}
    let value = ${s.getByOffset("global_idx")}
      + ${a.getByOffset("global_idx % channels")} + ${u.getByOffset("global_idx")};
    ${l.setByOffset("global_idx","value")}
  }`}},Hc=e=>{al(e.inputs),e.compute(sl(e.inputs))}}),Ra=q(()=>{"use strict";ae(),ue(),Re(),le(),ol=(e,t,r,i,n,s,a)=>{let u=Math.ceil(t/4),l="";typeof n=="string"?l=`${n}(a)`:l=n("a");let d=N("inputData",r,[u],4),h=Q("outputData",i,[u],4),c=[{name:"vec_size",type:"u32"}];return a&&c.push(...a),`
      ${e.registerUniforms(c).declareVariables(d,h)}

  ${s??""}

  ${e.mainStart()}
    ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}

    let a = ${d.getByOffset("global_idx")};
    ${h.setByOffset("global_idx",l)}
  }`},we=(e,t,r,i,n,s=e.dataType,a,u)=>{let l=[{type:12,data:Math.ceil(R.size(e.dims)/4)}];return a&&l.push(...a),{name:t,shaderCache:{hint:n,inputDependencies:["type"]},getShaderSource:d=>ol(d,R.size(e.dims),e.dataType,s,r,i,u),getRunData:d=>({outputs:[{dims:e.dims,dataType:s}],dispatchGroup:{x:Math.ceil(R.size(d[0].dims)/64/4)},programUniforms:l})}},Fc=e=>{e.compute(we(e.inputs[0],"Abs","abs"))},jc=e=>{e.compute(we(e.inputs[0],"Acos","acos"))},Kc=e=>{e.compute(we(e.inputs[0],"Acosh","acosh"))},Zc=e=>{e.compute(we(e.inputs[0],"Asin","asin"))},Yc=e=>{e.compute(we(e.inputs[0],"Asinh","asinh"))},Xc=e=>{e.compute(we(e.inputs[0],"Atan","atan"))},Qc=e=>{e.compute(we(e.inputs[0],"Atanh","atanh"))},Jc=e=>$e(e),eh=(e,t)=>{let r;switch(t.to){case 10:r="vec4<f16>";break;case 1:r="vec4<f32>";break;case 12:r="vec4<u32>";break;case 6:r="vec4<i32>";break;case 9:r="vec4<bool>";break;default:throw new RangeError(`not supported type (specified in attribute 'to' from 'Cast' operator): ${t.to}`)}e.compute(we(e.inputs[0],"Cast",r,void 0,t.cacheKey,t.to))},ul=e=>{let t,r,i=e.length>=2&&e[1].data!==0,n=e.length>=3&&e[2].data!==0;switch(e[0].dataType){case 1:t=i?e[1].getFloat32Array()[0]:-34028234663852886e22,r=n?e[2].getFloat32Array()[0]:34028234663852886e22;break;case 10:t=i?e[1].getUint16Array()[0]:64511,r=n?e[2].getUint16Array()[0]:31743;break;default:throw new Error("Unsupport data type")}return $e({min:t,max:r})},th=(e,t)=>{let r=t||ul(e.inputs),i=Le(e.inputs[0].dataType);e.compute(we(e.inputs[0],"Clip",n=>`clamp(${n}, vec4<${i}>(uniforms.min), vec4<${i}>(uniforms.max))`,void 0,r.cacheKey,void 0,[{type:e.inputs[0].dataType,data:r.min},{type:e.inputs[0].dataType,data:r.max}],[{name:"min",type:i},{name:"max",type:i}]),{inputs:[0]})},rh=e=>{e.compute(we(e.inputs[0],"Ceil","ceil"))},ih=e=>{e.compute(we(e.inputs[0],"Cos","cos"))},nh=e=>{e.compute(we(e.inputs[0],"Cosh","cosh"))},Nr=e=>$e(e),ah=(e,t)=>{let r=Le(e.inputs[0].dataType);e.compute(we(e.inputs[0],"Elu",i=>`elu_vf32(${i})`,`
  const elu_alpha_ = ${r}(${t.alpha});

  fn elu_f32(a: ${r}) -> ${r} {
  return select((exp(a) - 1.0) * elu_alpha_, a, a >= 0.0);
  }

  fn elu_vf32(v: vec4<${r}>) -> vec4<${r}> {
  return vec4(elu_f32(v.x), elu_f32(v.y), elu_f32(v.z), elu_f32(v.w));
  }`,t.cacheKey))},wi=(e="f32")=>`
const r0: ${e} = 0.3275911;
const r1: ${e} = 0.254829592;
const r2: ${e} = -0.284496736;
const r3: ${e} = 1.421413741;
const r4: ${e} = -1.453152027;
const r5: ${e} = 1.061405429;

fn erf_vf32(v: vec4<${e}>) -> vec4<${e}> {
  let absv = abs(v);
  let x = 1.0 / (1.0 + r0 * absv);
  return sign(v) * (1.0 - ((((r5 * x + r4) * x + r3) * x + r2) * x + r1) * x * exp(-absv * absv));
}`,sh=e=>{let t=Le(e.inputs[0].dataType);e.compute(we(e.inputs[0],"Erf",r=>`erf_vf32(${r})`,wi(t)))},oh=e=>{e.compute(we(e.inputs[0],"Exp","exp"))},uh=e=>{e.compute(we(e.inputs[0],"Floor","floor"))},lh=e=>{let t=Le(e.inputs[0].dataType);e.compute(we(e.inputs[0],"Gelu",r=>`0.5 * ${r} * (1.0 + erf_vf32(${r} * 0.7071067811865475))`,wi(t)))},dh=(e,t)=>{let r=Le(e.inputs[0].dataType);e.compute(we(e.inputs[0],"LeakyRelu",i=>`select(leaky_relu_alpha_ * ${i}, ${i}, ${i} >= vec4<${r}>(0.0))`,`const leaky_relu_alpha_ = ${r}(${t.alpha});`,t.cacheKey))},ph=e=>{e.compute(we(e.inputs[0],"Not",t=>`!${t}`))},ch=e=>{e.compute(we(e.inputs[0],"Neg",t=>`-${t}`))},hh=e=>{e.compute(we(e.inputs[0],"Reciprocal",t=>`1.0/${t}`))},fh=e=>{let t=Le(e.inputs[0].dataType);e.compute(we(e.inputs[0],"Relu",r=>`select(vec4<${t}>(0.0), ${r}, ${r} > vec4<${t}>(0.0))`))},mh=e=>{e.compute(we(e.inputs[0],"Sigmoid",t=>`(1.0 / (1.0 + exp(-${t})))`))},gh=e=>$e(e),yh=(e,t)=>{let r=Le(e.inputs[0].dataType);e.compute(we(e.inputs[0],"HardSigmoid",i=>`max(vec4<${r}>(0.0), min(vec4<${r}>(1.0), ${t.alpha} * ${i} + vec4<${r}>(${t.beta})))`,void 0,t.cacheKey))},bh=e=>{let t=Le(e.inputs[0].dataType);e.compute(we(e.inputs[0],"HardSwish",r=>`${r} * max(vec4<${t}>(0.0), min(vec4<${t}>(1.0), vec4<${t}>(${t}(1.0 / 6.0)) * ${r} + vec4<${t}>(0.5)))`))},_h=e=>{e.compute(we(e.inputs[0],"Sin","sin"))},wh=e=>{e.compute(we(e.inputs[0],"Sinh","sinh"))},$h=e=>{e.compute(we(e.inputs[0],"Sqrt","sqrt"))},vh=e=>{e.compute(we(e.inputs[0],"Tan","tan"))},kn=e=>`sign(${e}) * (1 - exp(-2 * abs(${e}))) / (1 + exp(-2 * abs(${e})))`,xh=e=>{e.compute(we(e.inputs[0],"Tanh",kn))},da=(e="f32")=>`
const fast_gelu_a: ${e} = 0.5;
const fast_gelu_b: ${e} = 0.7978845608028654;
const fast_gelu_c: ${e} = 0.035677408136300125;

fn tanh_v(v: vec4<${e}>) -> vec4<${e}> {
  return ${kn("v")};
}
`,pa=e=>`(fast_gelu_a + fast_gelu_a * tanh_v(${e} * (fast_gelu_c * ${e} * ${e} + fast_gelu_b))) * ${e}`,kh=e=>{let t=Le(e.inputs[0].dataType);e.compute(we(e.inputs[0],"FastGelu",pa,da(t),void 0,e.inputs[0].dataType))},Sh=(e,t)=>{let r=Le(e.inputs[0].dataType);return e.compute(we(e.inputs[0],"ThresholdedRelu",i=>`select(vec4<${r}>(0.0), ${i}, ${i} > thresholded_relu_alpha_)`,`const thresholded_relu_alpha_ = vec4<${r}>(${t.alpha});`,t.cacheKey)),0},Ih=e=>{e.compute(we(e.inputs[0],"Log","log"))},ll=(e,t)=>`
const alpha = vec4<${e}>(${t});
const one = ${e}(1.0);
const zero = ${e}(0.0);

fn quick_gelu_impl(x: vec4<${e}>) -> vec4<${e}> {
  let v = x *alpha;
  var x1 : vec4<${e}>;
  for (var i = 0; i < 4; i = i + 1) {
    if (v[i] >= zero) {
      x1[i] = one / (one + exp(-v[i]));
    } else {
      x1[i] = one - one / (one + exp(v[i]));
    }
  }
  return x * x1;
}
`,dl=e=>`quick_gelu_impl(${e})`,Th=(e,t)=>{let r=Le(e.inputs[0].dataType);e.compute(we(e.inputs[0],"QuickGelu",dl,ll(r,t.alpha),t.cacheKey,e.inputs[0].dataType))}}),Yy=q(()=>{"use strict";ue(),le(),Ra(),pl=e=>{if(e[0].dims.length!==3)throw new Error("input should have 3 dimensions");if(![2560,5120,10240].includes(e[0].dims[2]))throw new Error("hidden state should be 2560, 5120 or 10240");if(e[1].dims.length!==1)throw new Error("bias is expected to have 1 dimensions");if(e[0].dims[2]!==e[1].dims[0])throw new Error("last dimension of input and bias are not the same")},cl=e=>{let t=e[0].dims.slice();t[2]=t[2]/2;let r=N("input",e[0].dataType,e[0].dims,4),i=N("bias",e[0].dataType,[e[0].dims[2]],4),n=Q("output",e[0].dataType,t,4),s=R.size(t)/4,a=We(e[0].dataType);return{name:"BiasSplitGelu",getRunData:()=>({outputs:[{dims:t,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(s/64)}}),getShaderSource:u=>`
  const M_SQRT2 = sqrt(2.0);
  const halfChannels = ${e[0].dims[2]/4/2}u;

  ${u.declareVariables(r,i,n)}

  ${wi(a)}

  ${u.mainStart()}
    ${u.guardAgainstOutOfBoundsWorkgroupSizes(s)}
    let biasIdx = global_idx % halfChannels;
    let batchIndex = global_idx / halfChannels;
    let inputOffset = biasIdx + batchIndex * halfChannels * 2;
    let valueLeft = input[inputOffset] + bias[biasIdx];
    let valueRight = input[inputOffset + halfChannels] + bias[biasIdx + halfChannels];
    let geluRight = valueRight * 0.5 * (erf_vf32(valueRight / M_SQRT2) + 1);

    ${n.setByOffset("global_idx","valueLeft * geluRight")}
  }`}},Eh=e=>{pl(e.inputs),e.compute(cl(e.inputs))}}),Xy=q(()=>{"use strict";ae(),ue(),le(),hl=(e,t,r,i,n,s,a,u,l,d,h,c)=>{let f,b;typeof u=="string"?f=b=(w,I)=>`${u}((${w}),(${I}))`:typeof u=="function"?f=b=u:(f=u.scalar,b=u.vector);let y=Q("outputData",h,i.length,4),_=N("aData",l,t.length,4),k=N("bData",d,r.length,4),$;if(n)if(s){let w=R.size(t)===1,I=R.size(r)===1,S=t.length>0&&t[t.length-1]%4===0,T=r.length>0&&r[r.length-1]%4===0;w||I?$=y.setByOffset("global_idx",b(w?`${_.type.value}(${_.getByOffset("0")}.x)`:_.getByOffset("global_idx"),I?`${k.type.value}(${k.getByOffset("0")}.x)`:k.getByOffset("global_idx"))):$=`
            let outputIndices = ${y.offsetToIndices("global_idx * 4u")};
            let offsetA = ${_.broadcastedIndicesToOffset("outputIndices",y)};
            let offsetB = ${k.broadcastedIndicesToOffset("outputIndices",y)};
            ${y.setByOffset("global_idx",b(a||S?_.getByOffset("offsetA / 4u"):`${_.type.value}(${_.getByOffset("offsetA / 4u")}[offsetA % 4u])`,a||T?k.getByOffset("offsetB / 4u"):`${k.type.value}(${k.getByOffset("offsetB / 4u")}[offsetB % 4u])`))}
          `}else $=y.setByOffset("global_idx",b(_.getByOffset("global_idx"),k.getByOffset("global_idx")));else{if(!s)throw new Error("no necessary to use scalar implementation for element-wise binary op implementation.");let w=(I,S,T="")=>{let C=`aData[indexA${S}][componentA${S}]`,A=`bData[indexB${S}][componentB${S}]`;return`
            let outputIndices${S} = ${y.offsetToIndices(`global_idx * 4u + ${S}u`)};
            let offsetA${S} = ${_.broadcastedIndicesToOffset(`outputIndices${S}`,y)};
            let offsetB${S} = ${k.broadcastedIndicesToOffset(`outputIndices${S}`,y)};
            let indexA${S} = offsetA${S} / 4u;
            let indexB${S} = offsetB${S} / 4u;
            let componentA${S} = offsetA${S} % 4u;
            let componentB${S} = offsetB${S} % 4u;
            ${I}[${S}] = ${T}(${f(C,A)});
          `};h===9?$=`
            var data = vec4<u32>(0);
            ${w("data",0,"u32")}
            ${w("data",1,"u32")}
            ${w("data",2,"u32")}
            ${w("data",3,"u32")}
            outputData[global_idx] = dot(vec4<u32>(0x1, 0x100, 0x10000, 0x1000000), vec4<u32>(data));`:$=`
            ${w("outputData[global_idx]",0)}
            ${w("outputData[global_idx]",1)}
            ${w("outputData[global_idx]",2)}
            ${w("outputData[global_idx]",3)}
          `}return`
        ${e.registerUniform("vec_size","u32").declareVariables(_,k,y)}

        ${c??""}

        ${e.mainStart()}
        ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}
        ${$}
      }`},fl=(e,t,r,i,n,s,a=r.dataType)=>{let u=r.dims.map(Number),l=i.dims.map(Number),d=!R.areEqual(u,l),h=u,c=R.size(u),f=!1,b=!1,y=[d];if(d){let _=gr.calcShape(u,l,!1);if(!_)throw new Error("Can't perform binary op on the given tensors");h=_.slice(),c=R.size(h);let k=R.size(u)===1,$=R.size(l)===1,w=u.length>0&&u[u.length-1]%4===0,I=l.length>0&&l[l.length-1]%4===0;y.push(k),y.push($),y.push(w),y.push(I);let S=1;for(let T=1;T<h.length;T++){let C=u[u.length-T],A=l[l.length-T];if(C===A)S*=C;else break}S%4===0?(b=!0,f=!0):(k||$||w||I)&&(f=!0)}else f=!0;return y.push(f),{name:e,shaderCache:{hint:t+y.map(_=>_.toString()).join("_"),inputDependencies:["rank","rank"]},getShaderSource:_=>hl(_,u,l,h,f,d,b,n,r.dataType,i.dataType,a,s),getRunData:()=>({outputs:[{dims:h,dataType:a}],dispatchGroup:{x:Math.ceil(c/64/4)},programUniforms:[{type:12,data:Math.ceil(R.size(h)/4)},...te(u,l,h)]})}},pt=(e,t,r,i,n,s)=>{e.compute(fl(t,n??"",e.inputs[0],e.inputs[1],r,i,s))},zh=e=>{pt(e,"Add",(t,r)=>`${t}+${r}`)},Ch=e=>{pt(e,"Div",(t,r)=>`${t}/${r}`)},Ah=e=>{pt(e,"Equal",{scalar:(t,r)=>`u32(${t}==${r})`,vector:(t,r)=>`vec4<u32>(${t}==${r})`},void 0,void 0,9)},Oh=e=>{pt(e,"Mul",(t,r)=>`${t}*${r}`)},Bh=e=>{let t=N("input",e.inputs[0].dataType,e.inputs[0].dims).type.value;pt(e,"Pow",{scalar:(r,i)=>`pow_custom(${r},${i})`,vector:(r,i)=>`pow_vector_custom(${r},${i})`},`
    fn pow_custom(a : ${t}, b : ${t}) -> ${t} {
      if (b == ${t}(0.0)) {
        return ${t}(1.0);
      } else if (a < ${t}(0.0) && f32(b) != floor(f32(b))) {
        return ${t}(pow(f32(a), f32(b))); // NaN
      }
      return select(sign(a), ${t}(1.0), round(f32(abs(b) % ${t}(2.0))) != 1.0) * ${t}(${t==="i32"?"round":""}(pow(f32(abs(a)), f32(b))));
    }
    fn pow_vector_custom(a : vec4<${t}>, b : vec4<${t}>) -> vec4<${t}> {
      // TODO: implement vectorized pow
      return vec4<${t}>(pow_custom(a.x, b.x), pow_custom(a.y, b.y), pow_custom(a.z, b.z), pow_custom(a.w, b.w));
    }
      `)},Mh=e=>{pt(e,"Sub",(t,r)=>`${t}-${r}`)},Rh=e=>{pt(e,"Greater",{scalar:(t,r)=>`u32(${t}>${r})`,vector:(t,r)=>`vec4<u32>(${t}>${r})`},void 0,void 0,9)},Nh=e=>{pt(e,"Less",{scalar:(t,r)=>`u32(${t}<${r})`,vector:(t,r)=>`vec4<u32>(${t}<${r})`},void 0,void 0,9)},Dh=e=>{pt(e,"GreaterOrEqual",{scalar:(t,r)=>`u32(${t}>=${r})`,vector:(t,r)=>`vec4<u32>(${t}>=${r})`},void 0,void 0,9)},Ph=e=>{pt(e,"LessOrEqual",{scalar:(t,r)=>`u32(${t}<=${r})`,vector:(t,r)=>`vec4<u32>(${t}<=${r})`},void 0,void 0,9)}}),Qy=q(()=>{"use strict";ae(),ue(),Re(),le(),ml=(e,t)=>{if(!e||e.length<1)throw new Error("too few inputs");let r=0,i=e[r],n=i.dataType,s=i.dims.length;e.forEach((a,u)=>{if(u!==r){if(a.dataType!==n)throw new Error("input tensors should be one type");if(a.dims.length!==s)throw new Error("input tensors should have the same shape");a.dims.forEach((l,d)=>{if(d!==t&&l!==i.dims[d])throw new Error("non concat dimensions must match")})}})},gl=(e,t)=>`
  fn calculateInputIndex(index: u32) -> u32 {
    let sizeInConcatAxis = array<u32, ${e}u>(${t});
    for (var i: u32 = 0u; i < ${e}; i += 1u ) {
      if (index < sizeInConcatAxis[i]) {
        return i;
      }
    }
    return ${e}u;
  }`,yl=(e,t)=>{let r=e.length,i=[];for(let n=0;n<r;++n){let s=t.setByOffset("global_idx",e[n].getByIndices("indices"));r===1?i.push(s):n===0?i.push(`if (inputIndex == ${n}u) { ${s} }`):n===r-1?i.push(`else { ${s} }`):i.push(`else if (inputIndex == ${n}) { ${s} }`)}return i.join(`
`)},bl=(e,t,r,i)=>{let n=R.size(r),s=new Array(e.length),a=new Array(e.length),u=0,l=[],d=[],h=[{type:12,data:n}];for(let _=0;_<e.length;++_)u+=e[_].dims[t],s[_]=u,d.push(e[_].dims.length),a[_]=N(`input${_}`,i,d[_]),l.push("rank"),h.push({type:12,data:s[_]});for(let _=0;_<e.length;++_)h.push(...te(e[_].dims));h.push(...te(r));let c=Q("output",i,r.length),f=c.indicesGet("indices",t),b=Array.from(Array(s.length).keys()).map(_=>`uniforms.sizeInConcatAxis${_}`).join(","),y=_=>`

  ${(()=>{_.registerUniform("outputSize","u32");for(let k=0;k<e.length;k++)_.registerUniform(`sizeInConcatAxis${k}`,"u32");return _.declareVariables(...a,c)})()}

  ${gl(s.length,b)}

  ${_.mainStart()}
    ${_.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}

    var indices = ${c.offsetToIndices("global_idx")};

    let inputIndex = calculateInputIndex(${f});
    if (inputIndex != 0u) {
      let sizeInConcatAxis = array<u32, ${s.length}u>(${b});
      ${f} -= sizeInConcatAxis[inputIndex - 1u];
    }

    ${yl(a,c)}
  }`;return{name:"Concat",shaderCache:{hint:`${t}`,inputDependencies:l},getRunData:()=>({outputs:[{dims:r,dataType:i}],dispatchGroup:{x:Math.ceil(n/64)},programUniforms:h}),getShaderSource:y}},Uh=(e,t)=>{let r=e.inputs,i=r[0].dims,n=R.normalizeAxis(t.axis,i.length);ml(r,n);let s=i.slice();s[n]=r.reduce((u,l)=>u+(l.dims.length>n?l.dims[n]:0),0);let a=r.filter(u=>R.size(u.dims)>0);e.compute(bl(a,n,s,r[0].dataType),{inputs:a})},qh=e=>$e({axis:e.axis})}),lr=q(()=>{"use strict";ae(),ue(),ar=(e,t,r="f32")=>{switch(e.activation){case"Relu":return`value = max(value, ${t}(0.0));`;case"Sigmoid":return`value = (${t}(1.0) / (${t}(1.0) + exp(-value)));`;case"Clip":return`value = clamp(value, ${t}(${r}(uniforms.clip_min)), ${t}(${r}(uniforms.clip_max)));`;case"HardSigmoid":return`value = max(${t}(0.0), min(${t}(1.0), ${r}(uniforms.alpha) * value + ${r}(uniforms.beta)));`;case"LeakyRelu":return`value = select(${r}(uniforms.alpha) * value, value, value >= ${t}(0.0));`;case"Tanh":return`let e2x = exp(-2.0 * abs(value));
              value = sign(value) * (1.0 - e2x) / (1.0 + e2x);
        `;case"":return"";default:throw new Error(`Unsupported activation ${e.activation}`)}},sr=(e,t)=>{e.activation==="Clip"?t.push({type:1,data:e.clipMax},{type:1,data:e.clipMin}):e.activation==="HardSigmoid"?t.push({type:1,data:e.alpha},{type:1,data:e.beta}):e.activation==="LeakyRelu"&&t.push({type:1,data:e.alpha})},or=(e,t)=>{e.activation==="Clip"?t.push({name:"clip_max",type:"f32"},{name:"clip_min",type:"f32"}):e.activation==="HardSigmoid"?t.push({name:"alpha",type:"f32"},{name:"beta",type:"f32"}):e.activation==="LeakyRelu"&&t.push({name:"alpha",type:"f32"})},Na=e=>{let t=e?.activation||"";if(t==="HardSigmoid"){let[r,i]=e?.activation_params||[.2,.5];return{activation:t,alpha:r,beta:i}}else if(t==="Clip"){let[r,i]=e?.activation_params||[pc,cc];return{activation:t,clipMax:i,clipMin:r}}else if(t==="LeakyRelu"){let[r]=e?.activation_params||[.01];return{activation:t,alpha:r}}return{activation:t}}}),Da=q(()=>{"use strict";Ge=(e,t)=>{switch(e){case 1:return t;case 2:return`vec2<${t}>`;case 3:return`vec3<${t}>`;case 4:return`vec4<${t}>`;default:throw new Error(`${e}-component is not supported.`)}},Lh=e=>`
      ${e?"value = value + getBiasByOutputCoords(coords);":""}
      `}),Jy=q(()=>{"use strict";Wh=e=>`
fn getIndexFromCoords4D(coords : vec4<i32>, shape : vec4<i32>) -> i32 {
  return dot(coords, vec4<i32>(
      shape.y * shape.z * shape.w, shape.z * shape.w, shape.w, 1));
}
fn getOutputIndexFromCoords(coords : vec4<i32>) -> i32 {
  return dot(coords, vec4<i32>(
    i32(${e}.x), i32(${e}.y), i32(${e}.z), 1));
}
`}),Ua=q(()=>{"use strict";ae(),ue(),le(),lr(),Pr=(e,t,r,i,n)=>{let s=i-r;return`
      ${Array.from({length:r}).map((a,u)=>`
      if (${ee(t.shape,u,t.rank)} != 1) {
        ${t.indicesSet(e,u,ee(n,u+s,i))}
      } else {
        ${t.indicesSet(e,u,0)}
      }`).join("")}
`},Pa=(e,t,r,i,n=!1,s)=>{let a=e[0].dims,u=e[1].dims,l=a[a.length-2],d=u[u.length-1],h=a[a.length-1],c=Me(d),f=Me(h),b=Me(l),y=R.size(r)/c/b,_=e.length>2,k=i?i.slice(0,-2):r.slice(0,-2),$=[R.size(k),l,d],w=[{type:12,data:y},{type:12,data:l},{type:12,data:d},{type:12,data:h}];sr(t,w),w.push(...te(k,a,u)),_&&w.push(...te(e[2].dims)),w.push(...te($));let I=S=>{let T=Oa("batch_dims",e[0].dataType,k.length),C=N("a",e[0].dataType,a.length,f),A=N("b",e[1].dataType,u.length,c),x=Q("output",e[0].dataType,$.length,c),P=We(x.type.tensor),V=ar(t,x.type.value,P),K=[C,A],H="";if(_){let O=n?c:1;K.push(N("bias",e[2].dataType,e[2].dims.length,O)),H=`${n?`value += bias[col / ${O}];`:`value += ${x.type.value}(bias[row + i]);`}`}let j=[{name:"output_size",type:"u32"},{name:"M",type:"u32"},{name:"N",type:"u32"},{name:"K",type:"u32"}];or(t,j);let de=()=>{let O=`var a_data: ${C.type.value};`;for(let L=0;L<f;L++)O+=`
              let b_data${L} = b[(b_offset + (k + ${L}) * uniforms.N + col) / ${c}];`;for(let L=0;L<b;L++){O+=`a_data = a[(a_offset + (row + ${L}) * uniforms.K + k) / ${f}];`;for(let ne=0;ne<f;ne++)O+=`
            values[${L}] = fma(${A.type.value}(a_data${f===1?"":`[${ne}]`}), b_data${ne}, values[${L}]);
`}return O};return`
  ${S.registerUniforms(j).registerInternalVariables(T).declareVariables(...K,x)}
  ${S.mainStart()}
    ${S.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let col = (global_idx % (uniforms.N / ${c})) * ${c};
    var index1 = global_idx / (uniforms.N / ${c});
    let stride1 = uniforms.M / ${b};
    let row = (index1 % stride1) * ${b};
    let batch = index1 / stride1;

    ${r.length===2?"":`let batch_indices = ${T.offsetToIndices("batch")};`}

    var a_indices: ${C.type.indices};
    ${Pr("a_indices",C,C.rank-2,T.rank,"batch_indices")}
    ${C.indicesSet("a_indices",C.rank-2,0)}
    ${C.indicesSet("a_indices",C.rank-1,0)}
    let a_offset = ${C.indicesToOffset("a_indices")};

    var b_indices: ${A.type.indices};
    ${Pr("b_indices",A,A.rank-2,T.rank,"batch_indices")}
    ${A.indicesSet("b_indices",A.rank-2,0)}
    ${A.indicesSet("b_indices",A.rank-1,0)}
    let b_offset = ${A.indicesToOffset("b_indices")};
    var values: array<${x.type.value}, ${b}>;
    for (var k: u32 = 0u; k < uniforms.K; k = k + ${f}) {
      ${de()}
    }
    for (var i = 0u; i < ${b}u; i++) {
      var value = values[i];
      ${H}
      ${V}
      let cur_indices = ${x.type.indices}(batch, row + i, col);
      let offset = ${x.indicesToOffset("cur_indices")};
      ${x.setByOffset(`offset / ${c}`,"value")};
    }
  }
  `};return{name:"MatMulNaive",shaderCache:{hint:`${t.activation};${c};${f};${b};${n}`,inputDependencies:_?["rank","rank","rank"]:["rank","rank"]},getRunData:()=>({outputs:[{dims:s?s(r):r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(y/64)},programUniforms:w}),getShaderSource:I}}}),qa=q(()=>{"use strict";ae(),ue(),le(),lr(),Ua(),Da(),_l=(e,t)=>e?`
        mm_Asub[inputRow][inputCol] = mm_readA(batch,
          kStart + inputRow,
          globalRowStart / innerElementSize + inputCol${t?", batchIndices":""});
        `:`
        mm_Asub[inputRow][inputCol] = mm_readA(batch,
          globalRow + innerRow,
          kStart / innerElementSize + inputCol${t?", batchIndices":""});
        `,wl=(e,t)=>e?`
        let ACached0 = mm_Asub[k * innerElementSize][localRow];
        let ACached1 = mm_Asub[k * innerElementSize + 1][localRow];
        let ACached2 = mm_Asub[k * innerElementSize + 2][localRow];
        ${t===3?"":"let ACached3 = mm_Asub[k * innerElementSize + 3][localRow];"}
        for (var i = 0; i < rowPerThread; i = i + 1) {
          acc[i] = BCached0 * ACached0[i] + acc[i];
          acc[i] = BCached1 * ACached1[i] + acc[i];
          acc[i] = BCached2 * ACached2[i] + acc[i];
          ${t===3?"":"acc[i] = BCached3 * ACached3[i] + acc[i];"}
        }`:`
        for (var i = 0; i < rowPerThread; i = i + 1) {
          let ACached = mm_Asub[tileRow + i][k];
          acc[i] = BCached0 * ACached.x + acc[i];
          acc[i] = BCached1 * ACached.y + acc[i];
          acc[i] = BCached2 * ACached.z + acc[i];
          ${t===3?"":"acc[i] = BCached3 * ACached.w + acc[i];"}
        }`,ca=(e,t,r="f32",i,n=!1,s=32,a=!1,u=32)=>{let l=t[1]*e[1],d=t[0]*e[0],h=n?l:s,c=n?s:l,f=h/t[0],b=s/t[1];if(!((n&&f===4&&e[1]===4||!n&&(f===3||f===4))&&h%t[0]===0&&s%t[1]===0&&e[0]===4))throw new Error(`If transposeA ${n} is true, innerElementSize ${f} and workPerThread[1] ${e[1]} must be 4.
      Otherwise, innerElementSize ${f} must be 3 or 4.
  tileAWidth ${h} must be divisible by workgroupSize[0]${t[0]}. tileInner ${s} must be divisible by workgroupSize[1] ${t[1]}. colPerThread ${e[0]} must be 4.`);return`
var<workgroup> mm_Asub: array<array<vec${f}<${r}>, ${h/f}>, ${c}>;
var<workgroup> mm_Bsub: array<array<vec4<${r}>, ${d/e[0]}>, ${s}>;

const rowPerThread = ${e[1]};
const colPerThread = ${e[0]};
const innerElementSize = ${f};
const tileInner = ${s};

@compute @workgroup_size(${t[0]}, ${t[1]}, ${t[2]})
fn main(@builtin(local_invocation_id) localId : vec3<u32>,
        @builtin(global_invocation_id) globalId : vec3<u32>,
        @builtin(workgroup_id) workgroupId : vec3<u32>) {
  let localRow = i32(localId.y);
  let tileRow = localRow * rowPerThread;
  let tileCol = i32(localId.x);

  let globalRow =i32(globalId.y) * rowPerThread;
  let globalCol = i32(globalId.x);
  let batch = ${a?"0":"i32(globalId.z)"};
  ${i?`let batchIndices = ${i.offsetToIndices("u32(batch)")};`:""}
  let globalRowStart = i32(workgroupId.y) * ${l};

  let num_tiles = ${a?`${Math.ceil(u/s)}`:"(uniforms.dim_inner - 1) / tileInner + 1"};
  var kStart = ${a?`i32(globalId.z) * ${u}`:"0"};

  var acc: array<vec4<${r}>, rowPerThread>;

  // Loop over shared dimension.
  let tileRowB = localRow * ${b};
  for (var t = 0; t < num_tiles; t = t + 1) {
      // Load one tile of A into local memory.
      for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
          let inputRow = tileRow + innerRow;
          let inputCol = tileCol;
          ${_l(n,i)}
      }

      // Load one tile of B into local memory.
      for (var innerRow = 0; innerRow < ${b}; innerRow = innerRow + 1) {
          let inputRow = tileRowB + innerRow;
          let inputCol = tileCol;
          mm_Bsub[inputRow][inputCol] = mm_readB(batch, kStart + inputRow, globalCol${i?", batchIndices":""});
      }
      kStart = kStart + tileInner;
      workgroupBarrier();

      // Compute acc values for a single thread.
      for (var k = 0; k < tileInner / innerElementSize; k = k + 1) {
          let BCached0 = mm_Bsub[k * innerElementSize][tileCol];
          let BCached1 = mm_Bsub[k * innerElementSize + 1][tileCol];
          let BCached2 = mm_Bsub[k * innerElementSize + 2][tileCol];
          ${f===3?"":"let BCached3 = mm_Bsub[k * innerElementSize + 3][tileCol];"}

          ${wl(n,f)}
      }

      workgroupBarrier();
  }

  for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
      mm_write(batch, globalRow + innerRow, globalCol, acc[innerRow]);
  }
}`},Sn=(e,t)=>e?`
            mm_Asub[inputRow][inputCol] = mm_readA(batch,
              kStart + inputRow,
              globalRowStart + inputCol${t?", batchIndices":""});
            `:`
            mm_Asub[inputRow][inputCol] = mm_readA(batch,
              globalRowStart + inputRow,
              kStart + inputCol${t?", batchIndices":""});
            `,$l=e=>e?"let ACached = mm_Asub[k][tileRow + innerRow];":"let ACached = mm_Asub[tileRow + innerRow][k];",ha=(e,t,r="f32",i,n=!1,s=32,a=!1,u=32,l=!1)=>{let d=e[1]*t[1],h=e[0]*t[0],c=n?d:s,f=n?s:d;if(!(f%t[1]===0&&c%t[0]===0&&s%t[1]===0))throw new Error(`tileAHight ${f} must be divisible by workgroupSize[1]${t[1]}, tileAWidth ${c} must be divisible by workgroupSize[0]${t[0]}, tileInner ${s} must be divisible by workgroupSize[1]${t[1]}`);let b=f/t[1],y=c/t[0],_=s/t[1],k=l?`
    let localRow = i32(localId.y);
    let localCol = i32(localId.x);
    let globalRowStart = i32(workgroupId.y) * ${d};
    let globalColStart = i32(workgroupId.x) * ${h};

    // Loop over shared dimension.
    for (var t = 0; t < num_tiles; t = t + 1) {
      // Load one tile of A into local memory.
      for (var inputRow = localRow; inputRow < ${f}; inputRow = inputRow + ${t[1]}) {
        for (var inputCol = localCol; inputCol < ${c}; inputCol = inputCol + ${t[0]}) {
          ${Sn(n,i)}
        }
      }
      // Load one tile of B into local memory.
      for (var inputRow = localRow; inputRow < ${s}; inputRow = inputRow + ${t[1]}) {
            for (var inputCol = localCol; inputCol < ${h}; inputCol = inputCol + ${t[0]}) {
          mm_Bsub[inputRow][inputCol] = mm_readB(batch,
            kStart + inputRow,
            globalColStart + inputCol${i?", batchIndices":""});
        }
      }
      kStart = kStart + tileInner;
      workgroupBarrier();

      // Compute acc values for a single thread.
      var BCached : array<${r}, colPerThread>;
      for (var k = 0; k < tileInner; k = k + 1) {
        for (var inner = 0; inner < colPerThread; inner = inner + 1) {
          BCached[inner] = mm_Bsub[k][localCol + inner * ${t[0]}];
        }
        for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
          let ACached = ${n?`mm_Asub[k][localRow + innerRow * ${t[1]}];`:`mm_Asub[localRow + innerRow * ${t[1]}][k];`}
          for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
            acc[innerRow][innerCol] = acc[innerRow][innerCol] +
                ACached * BCached[innerCol];
          }
        }
      }
      workgroupBarrier();
    }
    for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
      let gRow = globalRowStart + localRow + innerRow * ${t[1]};
      for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
        let gCol = globalColStart + localCol + innerCol * ${t[0]};
        mm_write(batch, gRow, gCol, acc[innerRow][innerCol]);
      }
    }
    `:`
let tileRow = i32(localId.y) * rowPerThread;
let tileCol = i32(localId.x) * colPerThread;

let globalRow = i32(globalId.y) * rowPerThread;
let globalCol = i32(globalId.x) * colPerThread;
let globalRowStart = i32(workgroupId.y) * ${d};

let tileRowA = i32(localId.y) * ${b};
let tileColA = i32(localId.x) * ${y};
let tileRowB = i32(localId.y) * ${_};
// Loop over shared dimension.
for (var t = 0; t < num_tiles; t = t + 1) {
  // Load one tile of A into local memory.
  for (var innerRow = 0; innerRow < ${b}; innerRow = innerRow + 1) {
    for (var innerCol = 0; innerCol < ${y}; innerCol = innerCol + 1) {
      let inputRow = tileRowA + innerRow;
      let inputCol = tileColA + innerCol;
      ${Sn(n,i)}
    }
  }

  // Load one tile of B into local memory.
  for (var innerRow = 0; innerRow < ${_}; innerRow = innerRow + 1) {
    for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
      let inputRow = tileRowB + innerRow;
      let inputCol = tileCol + innerCol;
      mm_Bsub[inputRow][inputCol] = mm_readB(batch,
        kStart + inputRow,
        globalCol + innerCol${i?", batchIndices":""});
    }
  }
  kStart = kStart + tileInner;
  workgroupBarrier();

  // Compute acc values for a single thread.
  var BCached : array<${r}, colPerThread>;
  for (var k = 0; k < tileInner; k = k + 1) {
    for (var inner = 0; inner < colPerThread; inner = inner + 1) {
      BCached[inner] = mm_Bsub[k][tileCol + inner];
    }

    for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
      ${$l(n)}
      for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
        acc[innerRow][innerCol] = acc[innerRow][innerCol] + ACached * BCached[innerCol];
      }
    }
  }

  workgroupBarrier();
}

for (var innerRow = 0; innerRow < rowPerThread; innerRow = innerRow + 1) {
  for (var innerCol = 0; innerCol < colPerThread; innerCol = innerCol + 1) {
    mm_write(batch, globalRow + innerRow, globalCol + innerCol,
        acc[innerRow][innerCol]);
  }
}
`;return`
  var<workgroup> mm_Asub : array<array<${r}, ${c}>, ${f}>;
  var<workgroup> mm_Bsub : array<array<${r}, ${h}>, ${s}>;
  const rowPerThread = ${e[1]};
  const colPerThread = ${e[0]};
  const tileInner = ${s};

@compute @workgroup_size(${t[0]}, ${t[1]}, ${t[2]})
fn main(@builtin(local_invocation_id) localId : vec3<u32>,
        @builtin(global_invocation_id) globalId : vec3<u32>,
        @builtin(workgroup_id) workgroupId : vec3<u32>) {
    let batch = ${a?"0":"i32(globalId.z)"};
    ${i?`let batchIndices = ${i.offsetToIndices("u32(batch)")};`:""}
    let num_tiles = ${a?`${Math.ceil(u/s)}`:"(uniforms.dim_inner - 1) / tileInner + 1"};
    var kStart = ${a?`i32(globalId.z) * ${u}`:"0"};

    var acc : array<array<${r}, colPerThread>, rowPerThread>;
    ${k}
  }
`},vl=(e,t,r,i,n=!1)=>{let[s,a,u,l]=i,d=We(i[0].type.tensor);return`
    fn mm_readA(batch: i32, row: i32, colIn: i32, batchIndices: ${s.type.indices}) -> ${Ge(e,d)} {
      var value = ${Ge(e,d)}(0.0);
      let col = colIn * ${e};
      if(row < uniforms.dim_a_outer && col < uniforms.dim_inner)
      {
        var aIndices: ${a.type.indices};
        ${Pr("aIndices",a,a.rank-2,s.rank,"batchIndices")}
        ${a.indicesSet("aIndices",a.rank-2,"u32(row)")}
        ${a.indicesSet("aIndices",a.rank-1,"u32(colIn)")}
        value = ${a.getByIndices("aIndices")};
      }
      return value;
    }

    fn mm_readB(batch: i32, row: i32, colIn: i32, batchIndices: ${s.type.indices}) -> ${Ge(e,d)} {
      var value = ${Ge(e,d)}(0.0);
      let col = colIn * ${e};
      if(row < uniforms.dim_inner && col < uniforms.dim_b_outer)
      {
        var bIndices: ${u.type.indices};
        ${Pr("bIndices",u,u.rank-2,s.rank,"batchIndices")}
        ${u.indicesSet("bIndices",u.rank-2,"u32(row)")}
        ${u.indicesSet("bIndices",u.rank-1,"u32(colIn)")}
        value = ${u.getByIndices("bIndices")};
      }
      return value;
    }

    fn mm_write(batch: i32, row: i32, colIn: i32, valueIn: ${Ge(e,d)}) {
      let col = colIn * ${e};
      if (row < uniforms.dim_a_outer && col < uniforms.dim_b_outer) {
        var value = valueIn;
        let coords = vec3<i32>(batch, row, colIn);
        ${t?`value = value + ${n?"bias[colIn]":`${Ge(e,d)}(bias[row])`};`:""}
        ${r}
        ${l.setByIndices("vec3<u32>(coords)","value")}
      }
    }
    `},Si=(e,t,r,i,n=!1,s)=>{let a=e[0].dims,u=e[1].dims,l=a.slice(0,-2),d=u.slice(0,-2),h=i?i.slice(0,-2):r.slice(0,-2),c=R.size(h),f=a[a.length-2],b=a[a.length-1],y=u[u.length-1],_=b%4===0&&y%4===0,k=f<=8?[4,1,1]:[4,4,1],$=[8,8,1],w=[Math.ceil(y/$[0]/k[0]),Math.ceil(f/$[1]/k[1]),Math.ceil(c/$[2]/k[2])],I=_?4:1,S=[...l,f,b/I],T=S.length,C=[...d,b,y/I],A=C.length,x=[c,f,y/I],P=[{type:6,data:f},{type:6,data:y},{type:6,data:b}];sr(t,P),P.push(...te(h,S,C));let V=["rank","rank"],K=e.length>2;K&&(P.push(...te(e[2].dims)),V.push("rank")),P.push(...te(x));let H=j=>{let de=h.length,O=Oa("batchDims",e[0].dataType,de,1),L=We(e[0].dataType),ne=N("a",e[0].dataType,T,I),re=N("b",e[1].dataType,A,I),X=Q("result",e[0].dataType,x.length,I),pe=[ne,re];if(K){let xe=n?I:1;pe.push(N("bias",e[2].dataType,e[2].dims.length,xe))}let U=[{name:"dim_a_outer",type:"i32"},{name:"dim_b_outer",type:"i32"},{name:"dim_inner",type:"i32"}];or(t,U);let ie=We(X.type.tensor),J=ar(t,X.type.value,ie),Y=vl(I,K,J,[O,ne,re,X],n);return`
  ${j.registerUniforms(U).registerInternalVariables(O).declareVariables(...pe,X)}
  ${Y}
  ${_?ca(k,$,L,O):ha(k,$,L,O)}
                   `};return{name:"MatMul",shaderCache:{hint:`${k};${t.activation};${_};${n}`,inputDependencies:V},getRunData:()=>({outputs:[{dims:s?s(r):r,dataType:e[0].dataType}],dispatchGroup:{x:w[0],y:w[1],z:w[2]},programUniforms:P}),getShaderSource:H}}}),eb=q(()=>{"use strict";ae(),Ct(),le(),lr(),Da(),Jy(),qa(),xl=(e,t,r,i,n=!1,s,a=4,u=4,l=4,d="f32")=>{let h=P=>{switch(P){case 1:return"resData = x[xIndex];";case 3:return`resData = vec3<${d}>(x[xIndex], x[xIndex + 1], x[xIndex + 2]);`;case 4:return"resData = x[xIndex / 4];";default:throw new Error(`innerElementSize ${P} is not supported.`)}},c=P=>{switch(P){case 1:return"return w[row * i32(uniforms.w_shape[3]) + colIn];";case 4:return"return w[row * i32(uniforms.w_shape[3]) / 4 + colIn];";default:throw new Error(`innerElementSize ${P} is not supported.`)}},f=e?`
    let coord = vec4<i32>(batch, xRow, xCol, xCh);
    `:`
    let coord = vec4<i32>(batch, xCh, xRow, xCol);
    `,b=e?`
    let coords = vec4<i32>(
      batch,
      row / outWidth,
      row % outWidth,
      col);
    `:`
    let coords = vec4<i32>(
      batch,
      row,
      col / outWidth,
      col % outWidth);
    `,y=e?"i32(uniforms.x_shape[1])":"i32(uniforms.x_shape[2])",_=e?"i32(uniforms.x_shape[2])":"i32(uniforms.x_shape[3])",k=e?"row":"col",$=e?"col":"row",w=`
    let inChannels = i32(uniforms.w_shape[2]);
    let outWidth = ${e?"i32(uniforms.result_shape[2])":"i32(uniforms.result_shape[3])"};
    let outRow = ${k} / outWidth;
    let outCol = ${k} % outWidth;

    let WRow = ${$} / (i32(uniforms.w_shape[1]) * inChannels);
    let WCol = ${$} / inChannels % i32(uniforms.w_shape[1]);
    let xRow = outRow * uniforms.stride[0] + uniforms.dilation[0] * WRow - uniforms.pad[0];
    let xCol = outCol * uniforms.stride[1] + uniforms.dilation[1] * WCol - uniforms.pad[1];
    let xCh = ${$} % inChannels;
    var resData = ${Ge(a,d)}(0.0);
    // The bounds checking is always needed since we use it to pad zero for
    // the 'same' padding type.
    if (xRow >= 0 && xRow < ${y} && xCol >= 0 && xCol < ${_}) {
      ${f}
      let xIndex = getIndexFromCoords4D(coord, vec4<i32>(uniforms.x_shape));
      ${h(a)}
    }
    return resData;`,I=e?t&&i?`
    let col = colIn * ${a};
    ${w}`:`
    let col = colIn * ${a};
    if (row < uniforms.dim_a_outer && col < uniforms.dim_inner) {
      ${w}
    }
    return ${Ge(a,d)}(0.0);`:i&&r?`
    let col = colIn * ${a};
    ${w}`:`
    let col = colIn * ${a};
    if (row < uniforms.dim_inner && col < uniforms.dim_b_outer) {
      ${w}
    }
    return ${Ge(a,d)}(0.0);`,S=e?i&&r?c(u):`
    let col = colIn * ${u};
    if (row < uniforms.dim_inner && col < uniforms.dim_b_outer) {
      ${c(u)}
    }
    return ${Ge(u,d)}(0.0);`:`
    let col = colIn * ${u};
    if (row < uniforms.dim_inner && col < uniforms.dim_a_outer) {
      ${c(u)}
    }
    return ${Ge(u,d)}(0.0);`,T=Ge(l,d),C=Ge(e?a:u,d),A=Ge(e?u:a,d),x=ar(s,T,d);return`
    fn mm_readA(batch: i32, row : i32, colIn : i32) -> ${C} {
      ${e?I:S}
    }

    fn mm_readB(batch: i32, row : i32, colIn : i32) -> ${A} {
      ${e?S:I}
    }

    fn mm_write(batch: i32, row : i32, colIn : i32, valueIn : ${T}) {
      let col = colIn * ${l};
      if (row < uniforms.dim_a_outer && col < uniforms.dim_b_outer)
      {
      var value = valueIn;
      let outWidth = ${e?"i32(uniforms.result_shape[2])":"i32(uniforms.result_shape[3])"};
      ${b}
      ${Lh(n)}
      ${x}
      setOutputAtCoords(coords[0], coords[1], coords[2], coords[3], value);
      }
    }`},Vh=(e,t,r,i,n,s,a,u,l)=>{let d=t.format==="NHWC",h=d?e[0].dims[3]:e[0].dims[1],c=r[0],f=d?r[2]:r[3],b=d?r[1]:r[2],y=d?r[3]:r[1],_=d&&(h%4===0||h%3===0)&&y%4===0,k=d?y:f*b,$=d?f*b:y,w=[8,8,1],I=i<=8?[4,1,1]:[4,4,1],S=[Math.ceil(k/w[0]/I[0]),Math.ceil($/w[1]/I[1]),Math.ceil(c/w[2]/I[2])];be("verbose",()=>`[conv2d_mm_webgpu] dispatch = ${S}`);let T=_?d&&h%4!==0?3:4:1,C=w[1]*I[1],A=w[0]*I[0],x=Math.max(w[0]*T,w[1]),P=i%C===0,V=n%A===0,K=s%x===0,H=_?[T,4,4]:[1,1,1],j=[{type:6,data:i},{type:6,data:n},{type:6,data:s},{type:6,data:[t.pads[0],t.pads[1]]},{type:6,data:t.strides},{type:6,data:t.dilations}];sr(t,j),j.push(...te(e[0].dims,e[1].dims));let de=["rank","rank"];a&&(j.push(...te(e[2].dims)),de.push("rank")),j.push(...te(r));let O=L=>{let ne=[{name:"dim_a_outer",type:"i32"},{name:"dim_b_outer",type:"i32"},{name:"dim_inner",type:"i32"},{name:"pad",type:"i32",length:2},{name:"stride",type:"i32",length:2},{name:"dilation",type:"i32",length:2}];or(t,ne);let re=_?4:1,X=We(e[0].dataType),pe=`
      fn setOutputAtIndex(flatIndex : i32, value : ${_?`vec4<${X}>`:X}) {
        result[flatIndex] = ${_?`vec4<${X}>`:X}(value);
      }
      fn setOutputAtCoords(d0 : i32, d1 : i32, d2 : i32, d3 : i32, value : ${_?`vec4<${X}>`:X}) {
        let flatIndex = getOutputIndexFromCoords(vec4<i32>(d0, d1, d2, d3));
        setOutputAtIndex(flatIndex ${_?"/ 4":""}, value);
      }`,U=N("x",e[0].dataType,e[0].dims.length,T===3?1:T),ie=N("w",e[1].dataType,e[1].dims.length,re),J=[U,ie],Y=Q("result",e[0].dataType,r.length,re);if(a){let xe=N("bias",e[2].dataType,e[2].dims.length,re);J.push(xe),pe+=`
        fn getBiasByOutputCoords(coords : vec4<i32>) -> ${_?`vec4<${X}>`:X} {
          return bias[coords.${d?"w":"y"}${_?"/ 4":""}];
        }`}return`
        ${Wh("uniforms.result_strides")}
        //struct Uniforms { xShape : vec4<i32>, wShape : vec4<i32>, outShape : vec4<i32>,
        //  outShapeStrides: vec3<i32>, filterDims : vec2<i32>, pad : vec2<i32>, stride : vec2<i32>,
        //  dilation : vec2<i32>, dimAOuter : i32, dimBOuter : i32, dimInner : i32 };
        ${L.registerUniforms(ne).declareVariables(...J,Y)}
        ${pe}
        ${xl(d,P,V,K,a,t,H[0],H[1],H[2],X)}
        ${_?ca(I,w,X,void 0,!d,x):ha(I,w,X,void 0,!d,x,!1,void 0,u)}`};return{name:"Conv2DMatMul",shaderCache:{hint:`${t.cacheKey};${T};${_};${P};${V};${K};${C};${A};${x}`,inputDependencies:de},getRunData:()=>({outputs:[{dims:l?l(r):r,dataType:e[0].dataType}],dispatchGroup:{x:S[0],y:S[1],z:S[2]},programUniforms:j}),getShaderSource:O}}}),tb=q(()=>{"use strict";ae(),Ct(),ue(),le(),lr(),Da(),kl=e=>{let t=1;for(let r=0;r<e.length;r++)t*=e[r];return t},In=e=>typeof e=="number"?[e,e,e]:e,Er=(e,t)=>t<=1?e:e+(e-1)*(t-1),Sl=(e,t,r,i=1)=>{let n=Er(t,i);return Math.floor((e[0]*(r-1)-r+n)/2)},Tn=(e,t,r,i,n)=>{n==null&&(n=Sl(e,t[0],i[0]));let s=[0,0,0,r];for(let a=0;a<3;a++)e[a]+2*n>=t[a]&&(s[a]=Math.trunc((e[a]-t[a]+2*n)/i[a]+1));return s},Il=(e,t,r,i,n,s,a,u,l,d)=>{let h,c,f,b;if(e==="VALID"&&(e=0),typeof e=="number"){h={top:e,bottom:e,left:e,right:e,front:e,back:e};let y=Tn([t,r,i,1],[u,l,d],1,[n,s,a],e);c=y[0],f=y[1],b=y[2]}else if(Array.isArray(e)){if(!e.every((_,k,$)=>_===$[0]))throw Error(`Unsupported padding parameter: ${e}`);h={top:e[0],bottom:e[1],left:e[2],right:e[3],front:e[4],back:e[5]};let y=Tn([t,r,i,1],[u,l,d],1,[n,s,a],e[0]);c=y[0],f=y[1],b=y[2]}else if(e==="SAME_UPPER"){c=Math.ceil(t/n),f=Math.ceil(r/s),b=Math.ceil(i/a);let y=(c-1)*n+u-t,_=(f-1)*s+l-r,k=(b-1)*a+d-i,$=Math.floor(y/2),w=y-$,I=Math.floor(_/2),S=_-I,T=Math.floor(k/2),C=k-T;h={top:I,bottom:S,left:T,right:C,front:$,back:w}}else throw Error(`Unknown padding parameter: ${e}`);return{padInfo:h,outDepth:c,outHeight:f,outWidth:b}},Gh=(e,t,r,i,n,s=!1,a="channelsLast")=>{let u,l,d,h,c;if(a==="channelsLast")[u,l,d,h,c]=e;else if(a==="channelsFirst")[u,c,l,d,h]=e;else throw new Error(`Unknown dataFormat ${a}`);let[f,,b,y,_]=t,[k,$,w]=In(r),[I,S,T]=In(i),C=Er(b,I),A=Er(y,S),x=Er(_,T),{padInfo:P,outDepth:V,outHeight:K,outWidth:H}=Il(n,l,d,h,k,$,w,C,A,x),j=s?f*c:f,de=[0,0,0,0,0];return a==="channelsFirst"?de=[u,j,V,K,H]:a==="channelsLast"&&(de=[u,V,K,H,j]),{batchSize:u,dataFormat:a,inDepth:l,inHeight:d,inWidth:h,inChannels:c,outDepth:V,outHeight:K,outWidth:H,outChannels:j,padInfo:P,strideDepth:k,strideHeight:$,strideWidth:w,filterDepth:b,filterHeight:y,filterWidth:_,effectiveFilterDepth:C,effectiveFilterHeight:A,effectiveFilterWidth:x,dilationDepth:I,dilationHeight:S,dilationWidth:T,inShape:e,outShape:de,filterShape:t}},Hh=(e,t,r,i,n,s)=>{let a=s==="channelsLast",u=a?e[0].dims[3]:e[0].dims[1],l=!1,d=[64,1,1],h={x:r.map((w,I)=>I)},c=[Math.ceil(kl(h.x.map(w=>r[w]))/d[0]),1,1];be("verbose",()=>`[conv3d_naive_webgpu] dispatch = ${c}`);let f=l?a&&u%4!==0?3:4:1,b=R.size(r),y=[{type:12,data:b},{type:12,data:i},{type:12,data:n},{type:12,data:t.strides},{type:12,data:t.dilations}];sr(t,y),y.push(...te(e[0].dims,e[1].dims));let _=["rank","rank"],k=e.length===3;k&&(y.push(...te(e[2].dims)),_.push("rank")),y.push(...te(r));let $=w=>{let I=[{name:"output_size",type:"u32"},{name:"filter_dims",type:"u32",length:i.length},{name:"pads",type:"u32",length:n.length},{name:"strides",type:"u32",length:t.strides.length},{name:"dilations",type:"u32",length:t.dilations.length}];or(t,I);let S=l?4:1,T=We(e[0].dataType),C=N("x",e[0].dataType,e[0].dims.length,f===3?1:f),A=N("W",e[1].dataType,e[1].dims.length,S),x=[C,A],P=Q("result",e[0].dataType,r.length,S),V="";if(k){let j=N("bias",e[2].dataType,e[2].dims.length,S);x.push(j),V+=`
        fn getBiasByOutputCoords(coords : array<u32, 5>) -> ${l?`vec4<${T}>`:T} {
          return bias[${a?ee("coords",4,5):ee("coords",1,5)}${l?"/ 4":""}];
        }`}let K=Ge(f,T),H=ar(t,K,T);return`
            ${V}
            fn getX(d0 : u32, d1 : u32, d2 : u32, d3 : u32, d4 : u32) -> ${T} {
              let aIndices = array<u32, 5>(d0, d1, d2, d3, d4);
              return ${C.getByIndices("aIndices")};
            }
            fn getW(d0 : u32, d1 : u32, d2 : u32, d3 : u32, d4 : u32) -> ${T} {
              let aIndices = array<u32, 5>(d0, d1, d2, d3, d4);
              return ${A.getByIndices("aIndices")};
            }
          ${w.registerUniforms(I).declareVariables(...x,P)}
          ${w.mainStart()}
          ${w.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
              let coords = ${P.offsetToIndices("global_idx")};
              let batch = ${ee("coords",0,C.rank)};
              let d2 = ${a?ee("coords",C.rank-1,C.rank):ee("coords",1,C.rank)};
              let xFRCCorner = vec3<u32>(${a?ee("coords",1,C.rank):ee("coords",2,C.rank)},
              ${a?ee("coords",2,C.rank):ee("coords",3,C.rank)},
              ${a?ee("coords",3,C.rank):ee("coords",4,C.rank)}) * uniforms.strides - uniforms.pads;
              let xFCorner = xFRCCorner.x;
              let xRCorner = xFRCCorner.y;
              let xCCorner = xFRCCorner.z;
              let xShapeY = ${a?ee("uniforms.x_shape",1,C.rank):ee("uniforms.x_shape",2,C.rank)};
              let xShapeZ = ${a?ee("uniforms.x_shape",2,C.rank):ee("uniforms.x_shape",3,C.rank)};
              let xShapeW = ${a?ee("uniforms.x_shape",3,C.rank):ee("uniforms.x_shape",4,C.rank)};
              let xShapeU = ${a?ee("uniforms.x_shape",4,C.rank):ee("uniforms.x_shape",1,C.rank)};
              let inputDepthNearestVec4 = (xShapeU / 4) * 4;
              let inputDepthVec4Remainder = xShapeU % 4;

              var value = ${T}(0);
              for (var wF = 0u; wF < uniforms.filter_dims[0]; wF++) {
                let xF = xFCorner + wF * uniforms.dilations[0];
                if (xF < 0 || xF >= xShapeY) {
                  continue;
                }

                for (var wR = 0u; wR < uniforms.filter_dims[1]; wR++) {
                  let xR = xRCorner + wR * uniforms.dilations[1];
                  if (xR < 0 || xR >= xShapeZ) {
                    continue;
                  }

                  for (var wC = 0u; wC < uniforms.filter_dims[2]; wC++) {
                    let xC = xCCorner + wC * uniforms.dilations[2];
                    if (xC < 0 || xC >= xShapeW) {
                      continue;
                    }

                    for (var d1 = 0u; d1 < inputDepthNearestVec4; d1 += 4) {
                      ${a?`let xValues = vec4<${T}>(
                               getX(batch, xF, xR, xC, d1),
                               getX(batch, xF, xR, xC, d1 + 1),
                               getX(batch, xF, xR, xC, d1 + 2),
                               getX(batch, xF, xR, xC, d1 + 3));
                            `:`let xValues = vec4<${T}>(
                               getX(batch, d1, xF, xR, xC),
                               getX(batch, d1 + 1, xF, xR, xC),
                               getX(batch, d1 + 2, xF, xR, xC),
                               getX(batch, d1 + 3, xF, xR, xC));
                            `}
                            let wValues = vec4<${T}>(
                              getW(d2, d1, wF, wR, wC),
                              getW(d2, d1 + 1, wF, wR, wC),
                              getW(d2, d1 + 2, wF, wR, wC),
                              getW(d2, d1 + 3, wF, wR, wC));
                      value += dot(xValues, wValues);
                    }
                    if (inputDepthVec4Remainder == 1) {
                        ${a?`value += getX(batch, xF, xR, xC, inputDepthNearestVec4)
                          * getW(d2, inputDepthNearestVec4, wF, wR, wC);`:`value += getX(batch, inputDepthNearestVec4, xF, xR, xC)
                          * getW(d2, inputDepthNearestVec4, wF, wR, wC);`}
                    } else if (inputDepthVec4Remainder == 2) {
                      ${a?`let xValues = vec2<${T}>(
                        getX(batch, xF, xR, xC, inputDepthNearestVec4),
                        getX(batch, xF, xR, xC, inputDepthNearestVec4 + 1));
                      `:`let xValues = vec2<${T}>(
                        getX(batch, inputDepthNearestVec4, xF, xR, xC),
                        getX(batch, inputDepthNearestVec4 + 1, xF, xR, xC));
                    `}
                    let wValues = vec2<${T}>(
                      getW(d2, inputDepthNearestVec4, wF, wR, wC),
                      getW(d2, inputDepthNearestVec4 + 1, wF, wR, wC));
                      value += dot(xValues, wValues);
                    } else if (inputDepthVec4Remainder == 3) {
                      ${a?`let xValues = vec3<${T}>(
                        getX(batch, xF, xR, xC, inputDepthNearestVec4),
                        getX(batch, xF, xR, xC, inputDepthNearestVec4 + 1),
                        getX(batch, xF, xR, xC, inputDepthNearestVec4 + 2));
                      `:`let xValues = vec3<${T}>(
                        getX(batch, inputDepthNearestVec4, xF, xR, xC),
                        getX(batch, inputDepthNearestVec4 + 1, xF, xR, xC),
                        getX(batch, inputDepthNearestVec4 + 2, xF, xR, xC));
                    `}
                    let wValues = vec3<${T}>(
                      getW(d2, inputDepthNearestVec4, wF, wR, wC),
                      getW(d2, inputDepthNearestVec4 + 1, wF, wR, wC),
                      getW(d2, inputDepthNearestVec4 + 2, wF, wR, wC));
                      value += dot(xValues, wValues);
                    }
                  }
                }
              }
              ${k?"value = value + getBiasByOutputCoords(coords)":""};
              ${H}
              result[global_idx] = ${T}(value);
          }`};return{name:"Conv3DNaive",shaderCache:{hint:`${t.cacheKey};${a};${f};${k}`,inputDependencies:_},getRunData:()=>({outputs:[{dims:r,dataType:e[0].dataType}],dispatchGroup:{x:c[0],y:c[1],z:c[2]},programUniforms:y}),getShaderSource:$}}}),rb=q(()=>{"use strict";ae(),ue(),le(),lr(),Fh=(e,t,r,i)=>{let n=e.length>2,s=n?"value += b[output_channel];":"",a=e[0].dims,u=e[1].dims,l=t.format==="NHWC",d=l?r[3]:r[1],h=d/t.group,c=l&&h>=4?Me(d):1,f=R.size(r)/c,b=[{type:12,data:f},{type:12,data:t.dilations},{type:12,data:[t.strides[0],t.strides[1]]},{type:12,data:[t.pads[0],t.pads[1]]},{type:12,data:h}];sr(t,b),b.push(...te(a,[u[0],u[1],u[2],u[3]/c]));let y=n?["rank","rank","rank"]:["rank","rank"];b.push(...te([r[0],r[1],r[2],r[3]/c]));let _=k=>{let $=Q("output",e[0].dataType,r.length,c),w=We($.type.tensor),I=ar(t,$.type.value,w),S=N("x",e[0].dataType,a.length),T=N("w",e[1].dataType,u.length,c),C=[S,T];n&&C.push(N("b",e[2].dataType,e[2].dims,c));let A=[{name:"output_size",type:"u32"},{name:"dilations",type:"u32",length:t.dilations.length},{name:"strides",type:"u32",length:2},{name:"pads",type:"u32",length:2},{name:"output_channels_per_group",type:"u32"}];or(t,A);let x=l?`
      for (var wHeight: u32 = 0u; wHeight < uniforms.w_shape[0]; wHeight++) {
        let xHeight = xRCCorner.x + wHeight * uniforms.dilations[0];

        if (xHeight < 0u || xHeight >= uniforms.x_shape[1]) {
          continue;
        }

        for (var wWidth: u32 = 0u; wWidth < uniforms.w_shape[1]; wWidth++) {
          let xWidth = xRCCorner.y + wWidth * uniforms.dilations[1];
          if (xWidth < 0u || xWidth >= uniforms.x_shape[2]) {
            continue;
          }

          for (var wInChannel: u32 = 0u; wInChannel < uniforms.w_shape[2]; wInChannel++) {
            let input_channel = in_channel_offset + wInChannel;
            let xVal = ${S.get("batch","xHeight","xWidth","input_channel")};
            let wVal = ${T.get("wHeight","wWidth","wInChannel","output_channel")};
            value += xVal * wVal;
          }
        }
      }
      `:`
      for (var wInChannel: u32 = 0u; wInChannel < uniforms.w_shape[1]; wInChannel++) {
        let input_channel = in_channel_offset + wInChannel;
        for (var wHeight: u32 = 0u; wHeight < uniforms.w_shape[2]; wHeight++) {
          let xHeight = xRCCorner.x + wHeight * uniforms.dilations[0];

          if (xHeight < 0u || xHeight >= uniforms.x_shape[2]) {
            continue;
          }

          for (var wWidth: u32 = 0u; wWidth < uniforms.w_shape[3]; wWidth++) {
            let xWidth = xRCCorner.y + wWidth * uniforms.dilations[1];
            if (xWidth < 0u || xWidth >= uniforms.x_shape[3]) {
              continue;
            }

            let xVal = ${S.get("batch","input_channel","xHeight","xWidth")};
            let wVal = ${T.get("output_channel","wInChannel","wHeight","wWidth")};
            value += xVal * wVal;
          }
        }
      }
      `;return`
  ${k.registerUniforms(A).declareVariables(...C,$)}

  ${k.mainStart()}
    ${k.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let outputIndices = ${$.offsetToIndices("global_idx")};
    let batch: u32 = outputIndices[0];
    let output_channel: u32 = outputIndices[${l?3:1}];
    let xRCCorner: vec2<u32> = vec2<u32>(outputIndices[${l?1:2}], outputIndices[${l?2:3}]) * uniforms.strides - uniforms.pads;
    let group_id: u32 = output_channel * ${c} / uniforms.output_channels_per_group;
    var in_channel_offset = group_id * uniforms.w_shape[${l?2:1}];

    var value: ${$.type.value} = ${$.type.value}(0);
    ${x}
    ${s}
    ${I}
    ${$.setByOffset("global_idx","value")}
  }`};return{name:"GroupedConv",shaderCache:{hint:`${t.cacheKey}_${c}`,inputDependencies:y},getRunData:()=>({outputs:[{dims:i?i(r):r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(f/64)},programUniforms:b}),getShaderSource:_}},jh=(e,t,r,i)=>{let n=e.length>2,s=Me(r[3]),a=Me(r[2]),u=R.size(r)/s/a,l=[e[0].dims[0],e[0].dims[1],e[0].dims[2],e[0].dims[3]/s],d=[e[1].dims[0],e[1].dims[1],e[1].dims[2],e[1].dims[3]/s],h=[r[0],r[1],r[2],r[3]/s],c=[{type:12,data:u},{type:6,data:[t.strides[0],t.strides[1]]},{type:6,data:[t.pads[0],t.pads[1]]}];sr(t,c),c.push(...te(l,d,h));let f=(a-1)*t.strides[1]+d[1],b=y=>{let _=Q("output",e[0].dataType,h.length,s),k=We(_.type.tensor),$=ar(t,_.type.value,k),w=N("x",e[0].dataType,l.length,s),I=N("w",e[1].dataType,d.length,s),S=[w,I];n&&S.push(N("b",e[2].dataType,e[2].dims,s));let T=n?"value += b[output_channel];":"",C=[{name:"output_size",type:"u32"},{name:"strides",type:"i32",length:2},{name:"pads",type:"i32",length:2}];return or(t,C),`
  ${y.registerUniforms(C).declareVariables(...S,_)}
  ${y.mainStart()}
    ${y.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let width0 = uniforms.output_shape[3];
    let output_channel = global_idx % width0;
    var index1 = global_idx / width0;
    let width1 = uniforms.output_shape[2] / ${a}u;
    let col = (index1 % width1) * ${a}u;
    index1 = index1 / width1;
    let row = index1 % uniforms.output_shape[1];
    let batch = index1 / uniforms.output_shape[1];

    let x_corner = vec2<i32>(i32(row), i32(col)) * uniforms.strides - uniforms.pads;

    var x_vals: array<${w.type.value}, ${f}>;
    var values: array<${_.type.value}, ${a}>;
    let input_channel = output_channel;
    // Use constant instead of uniform can give better performance for w's height/width.
    for (var w_height: u32 = 0u; w_height < ${d[0]}; w_height++) {
      let x_height = x_corner.x + i32(w_height);
      if (x_height >= 0 && u32(x_height) < uniforms.x_shape[1]) {
        for (var i = 0; i < ${f}; i++) {
          let x_width = x_corner.y + i;
          if (x_width >= 0 && u32(x_width) < uniforms.x_shape[2]) {
            x_vals[i] = ${w.get("batch","u32(x_height)","u32(x_width)","input_channel")};
          } else {
            x_vals[i] = ${w.type.value}(0);
          }
        }
        for (var w_width: u32 = 0u; w_width < ${d[1]}; w_width++) {
          let w_val = ${I.get("w_height","w_width","0","output_channel")};
          for (var i = 0u; i < ${a}u; i++) {
            values[i] = fma(x_vals[i * u32(uniforms.strides[1]) + w_width], w_val, values[i]);
          }
        }
      }
    }

    for (var i = 0u; i < ${a}u; i++) {
      var value = values[i];
      ${T}
      ${$}
      ${_.set("batch","row","col + i","output_channel","value")};
    }
  }`};return{name:"GroupedConv-Vectorize",shaderCache:{hint:`${t.cacheKey};${s};${a};${f};${d[0]};${d[1]}`,inputDependencies:n?["rank","rank","type"]:["rank","rank"]},getRunData:()=>({outputs:[{dims:i?i(r):r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(u/64)},programUniforms:c}),getShaderSource:b}}}),ib=q(()=>{"use strict";ue(),eb(),tb(),qa(),rb(),lr(),Ua(),Gt(),Tl=(e,t,r,i,n,s)=>{let a=e[0],u=e.slice(s?1:2,s?3:4),l=u.length,d=t[0],h=t.slice(2).map((f,b)=>f+(f-1)*(r[b]-1)),c=u.map((f,b)=>f+i[b]+i[b+l]).map((f,b)=>Math.floor((f-h[b]+n[b])/n[b]));return c.splice(0,0,a),c.splice(s?3:1,0,d),c},ci=[2,3,1,0],El=(e,t)=>{if(!e||e.length!==2&&e.length!==3)throw new Error("Conv requires 2 or 3 inputs");if(e[0].dims.length>5)throw new Error("greater than 5D is not supported");if(e[0].dims.length!==e[1].dims.length)throw new Error("filter does not have same dimension as input");let r=e[0].dims[t.format==="NHWC"?e[0].dims.length-1:1],i=e[1].dims[1]*t.group;if(r!==i)throw new Error("FILTER_IN_CHANNEL should be equal to DATA_CHANNEL");if(e.length===3&&(e[2].dims.length!==1||e[1].dims[0]!==e[2].dims[0]))throw new Error("invalid bias");let n=e[0].dims.length-2;if(t.dilations.length!==n)throw new Error(`dilations should be ${n}D`);if(t.strides.length!==n)throw new Error(`strides should be ${n}D`);if(t.pads.length!==n*2)throw new Error(`pads should be ${n*2}D`);if(t.kernelShape.length!==0&&t.kernelShape.length!==e[1].dims.length-2)throw new Error("invalid kernel shape")},hi=(e,t)=>{let r=e.kernelShape.slice();r.length<t[1].dims.length-2&&r.push(...Array(t[1].dims.length-2-r.length).fill(0));for(let s=2;s<t[1].dims.length;++s)r[s-2]===0&&(r[s-2]=t[1].dims[s]);let i=e.pads.slice();xi.adjustPadsBasedOnAutoPad(t[0].dims,e.strides,e.dilations,r,i,e.format==="NHWC",e.autoPad);let n=Object.assign({},e);return Object.assign(n,{kernelShape:r,pads:i}),n},fa=e=>{let t=Na(e),r=e.format,i=["NOTSET","VALID","SAME_UPPER","SAME_LOWER"][e.auto_pad],n=e.dilations,s=e.group,a=e.kernel_shape,u=e.pads,l=e.strides,d=e.w_is_const();return{autoPad:i,format:r,dilations:n,group:s,kernelShape:a,pads:u,strides:l,wIsConst:d,...t,cacheKey:`${e.format};${t.activation};`}},En=(e,t,r,i)=>{let n=r.format==="NHWC",s=Tl(t[0].dims,t[1].dims,r.dilations,r.pads,r.strides,n);if(r.group!==1){let C=[t[0]];if(n){let A=e.kernelCustomData.wT??e.compute(Xe(t[1],ci),{inputs:[1],outputs:[r.wIsConst?-2:-1]})[0];r.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=A),C.push(A)}else C.push(t[1]);t.length===3&&C.push(t[2]),!e.adapterInfo.isArchitecture("ampere")&&n&&t[1].dims[0]===r.group&&t[1].dims[1]===1&&r.dilations[0]===1&&r.dilations[1]===1?e.compute(jh(C,r,s,i),{inputs:C}):e.compute(Fh(C,r,s,i),{inputs:C});return}let a=t.length===3,u=t[0].dims[n?1:2],l=t[0].dims[n?2:3],d=t[0].dims[n?3:1],h=t[1].dims[2],c=t[1].dims[3],f=s[n?1:2],b=s[n?2:3],y=s[n?3:1],_=n&&h===u&&c===l&&r.pads[0]===0&&r.pads[1]===0;if(_||h===1&&c===1&&r.dilations[0]===1&&r.dilations[1]===1&&r.strides[0]===1&&r.strides[1]===1&&r.pads[0]===0&&r.pads[1]===0){let C=s[0],A,x,P,V=[];if(n){let j=e.kernelCustomData.wT??e.compute(Xe(t[1],ci),{inputs:[1],outputs:[r.wIsConst?-2:-1]})[0];if(r.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=j),_){let de=u*l*d;A=t[0].reshape([1,C,de]),x=j.reshape([1,de,y]),P=[1,C,y]}else A=t[0].reshape([C,u*l,d]),x=j.reshape([1,d,y]),P=[C,f*b,y];V.push(A),V.push(x)}else A=t[0].reshape([C,d,u*l]),x=t[1].reshape([1,y,d]),P=[C,y,f*b],V.push(x),V.push(A);a&&V.push(t[2]);let K=P[2],H=V[0].dims[V[0].dims.length-1];K<8&&H<8?e.compute(Pa(V,r,s,P,n,i),{inputs:V}):e.compute(Si(V,r,s,P,n,i),{inputs:V});return}let k=!0,$=e.kernelCustomData.wT??e.compute(Xe(t[1],ci),{inputs:[1],outputs:[r.wIsConst?-2:-1]})[0];r.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=$);let w=[t[0],$];a&&w.push(t[2]);let I=n?f*b:y,S=n?y:f*b,T=h*c*d;e.compute(Vh(w,r,s,I,S,T,a,k,i),{inputs:w})},zl=(e,t)=>{let r=t.format==="NHWC",i=[e.inputs[0].reshape(r?[e.inputs[0].dims[0],1,e.inputs[0].dims[1],e.inputs[0].dims[2]]:[e.inputs[0].dims[0],e.inputs[0].dims[1],1,e.inputs[0].dims[2]]),e.inputs[1].reshape([e.inputs[1].dims[0],e.inputs[1].dims[1],1,e.inputs[1].dims[2]])];e.inputs.length===3&&i.push(e.inputs[2]);let n=[0,t.pads[0],0,t.pads[1]],s=[1].concat(t.strides),a=[1].concat(t.dilations),u=[1].concat(t.kernelShape),l=hi({...t,pads:n,strides:s,dilations:a,kernelShape:u},i);En(e,i,l,d=>r?[d[0],d[2],d[3]]:[d[0],d[1],d[3]])},Cl=(e,t,r)=>{let i=r.format==="NHWC"?"channelsLast":"channelsFirst",n=hi(r,t),s=r.autoPad==="NOTSET"?r.pads:r.autoPad,a=Gh(t[0].dims,t[1].dims,r.strides,r.dilations,s,!1,i);e.compute(Hh(t,n,a.outShape,[a.filterDepth,a.filterHeight,a.filterWidth],[a.padInfo.front,a.padInfo.top,a.padInfo.left],i))},ma=(e,t)=>{if(El(e.inputs,t),e.inputs[0].dims.length===3)zl(e,t);else if(e.inputs[0].dims.length===5)Cl(e,e.inputs,t);else{let r=hi(t,e.inputs);En(e,e.inputs,r)}}}),nb=q(()=>{"use strict";ae(),Ct(),ue(),le(),Kh=(e,t,r)=>{let i=e.length>2,n=t.outputShape,s=t.format==="NHWC",a=t.group,u=e[1].dims,l=u[2]/a,d=u[3],h=s?Me(l):1,c=s&&d===1&&l>=4,f=c?Math.floor(l/4)*4:Math.floor(l/h)*h,b=l-f,y=s?Me(d):1,_=s?d===1?h:y:1,k=R.size(n)/y,$=[Math.ceil(k/64),1,1];be("verbose",()=>`[conv2d_backprop_webgpu] dispatch = ${$}`);let w=["rank","rank"],I=[t.strides[0],t.strides[1]],S=[t.kernelShape[s?1:2],t.kernelShape[s?2:3]],T=[t.dilations[0],t.dilations[1]],C=[S[0]+(t.dilations[0]<=1?0:(t.kernelShape[s?1:2]-1)*(t.dilations[0]-1)),S[1]+(t.dilations[1]<=1?0:(t.kernelShape[s?2:3]-1)*(t.dilations[1]-1))],A=[C[0]-1-Math.floor((t.pads[0]+t.pads[2])/2),C[1]-1-Math.floor((t.pads[1]+t.pads[3])/2)],x=[{type:12,data:k},{type:12,data:I},{type:12,data:S},{type:12,data:T},{type:12,data:C},{type:6,data:A},{type:12,data:f},{type:12,data:l},{type:12,data:d},...te(e[0].dims,e[1].dims)];i&&(x.push(...te(e[2].dims)),w.push("rank")),x.push(...te(n));let P=V=>{let K=[{name:"output_size",type:"u32"},{name:"strides",type:"u32",length:I.length},{name:"filter_dims",type:"u32",length:S.length},{name:"dilations",type:"u32",length:S.length},{name:"effective_filter_dims",type:"u32",length:C.length},{name:"pads",type:"i32",length:A.length},{name:"input_channels_per_group_int",type:"u32"},{name:"input_channels_per_group",type:"u32"},{name:"output_channels_per_group",type:"u32"}],H=We(e[0].dataType),j=s?1:2,de=s?2:3,O=s?3:1,L=N("W",e[1].dataType,e[1].dims.length,_),ne=N("Dy",e[0].dataType,e[0].dims.length,h),re=[ne,L];i&&re.push(N("bias",e[2].dataType,[n[O]].length,y));let X=Q("result",e[0].dataType,n.length,y),pe=()=>{let J="";if(c)h===4?J+=`
        let xValue = ${ne.getByOffset("x_offset")};
        let wValue = ${L.getByOffset("w_offset")};
        dotProd = dotProd + dot(xValue, wValue);
        x_offset += 1u;
        w_offset += 1u;`:h===2?J+=`
          dotProd = dotProd + dot(vec4<${H}>(${ne.getByOffset("x_offset")}, ${ne.getByOffset("x_offset + 1u")}), vec4<${H}>(${L.getByOffset("w_offset")}, ${L.getByOffset("w_offset + 1u")}));
          x_offset += 2u;
          w_offset += 2u;`:h===1&&(J+=`
          dotProd = dotProd + dot(vec4<${H}>(${ne.getByOffset("x_offset")}, ${ne.getByOffset("x_offset + 1u")}, ${ne.getByOffset("x_offset + 2u")}, ${ne.getByOffset("x_offset + 3u")}), vec4<${H}>(${L.getByOffset("w_offset")}, ${L.getByOffset("w_offset + 1u")}, ${L.getByOffset("w_offset + 2u")}, ${L.getByOffset("w_offset + 3u")}));
          x_offset += 4u;
          w_offset += 4u;`);else if(J+=`
                  let xValue = ${s?ne.getByOffset(`${ne.indicesToOffset(`${ne.type.indices}(batch, idyR, idyC, inputChannel)`)} / ${h}`):ne.get("batch","inputChannel","idyR","idyC")};
        `,h===1)J+=`
          let w_offset = ${L.indicesToOffset(`${L.type.indices}(u32(wRPerm), u32(wCPerm), inputChannel, wOutChannel)`)};
          let wValue = ${L.getByOffset(`w_offset / ${_}`)};
          dotProd = dotProd + xValue * wValue;`;else for(let Y=0;Y<h;Y++)J+=`
            let wValue${Y} = ${L.getByOffset(`${L.indicesToOffset(`${L.type.indices}(u32(wRPerm), u32(wCPerm), inputChannel + ${Y}, wOutChannel)`)} / ${_}`)};
            dotProd = dotProd + xValue[${Y}] * wValue${Y};`;return J},U=()=>{if(b===0)return"";if(!c)throw new Error(`packInputAs4 ${c} is not true.`);let J="";if(h===1){J+="dotProd = dotProd";for(let Y=0;Y<b;Y++)J+=`
            + ${ne.getByOffset(`x_offset + ${Y}`)} * ${L.getByOffset(`w_offset + ${Y}`)}`;J+=";"}else if(h===2){if(b!==2)throw new Error(`Invalid inputChannelsRemainder ${b}.`);J+=`
          let xValue = ${ne.getByOffset("x_offset")};
          let wValue = ${L.getByOffset("w_offset")};
          dotProd = dotProd + dot(xValue, wValue);`}return J},ie=`
            let outputIndices = ${X.offsetToIndices(`global_idx * ${y}`)};
            let batch = ${X.indicesGet("outputIndices",0)};
            let d1 = ${X.indicesGet("outputIndices",O)};
            let r = ${X.indicesGet("outputIndices",j)};
            let c = ${X.indicesGet("outputIndices",de)};
            let dyCorner = vec2<i32>(i32(r), i32(c)) - uniforms.pads;
            let dyRCorner = dyCorner.x;
            let dyCCorner = dyCorner.y;
            let groupId = d1 / uniforms.output_channels_per_group;
            let wOutChannel = d1 - groupId * uniforms.output_channels_per_group;
            // Convolve dy(?, ?, d2) with w(:, :, d1, d2) to compute dx(xR, xC, d1).
            // ? = to be determined. : = across all values in that axis.
            var dotProd = ${X.type.value}(0.0);
            var wR: u32 = 0;
            if (uniforms.dilations.x == 1) {
              // Minimum wR >= 0 that satisfies (dyRCorner + wR) % (uniforms.strides.x) == 0
              wR = u32(((dyRCorner + i32(uniforms.strides.x) - 1) / i32(uniforms.strides.x)) * i32(uniforms.strides.x) - dyRCorner);
            }
            for (; wR < uniforms.effective_filter_dims.x; wR = wR + 1) {
              if (wR % uniforms.dilations.x != 0) {
                continue;
              }
              let dyR = (${H}(dyRCorner) + ${H}(wR)) / ${H}(uniforms.strides[0]);
              let wRPerm = uniforms.filter_dims.x - 1 - wR / uniforms.dilations.x;
              if (dyR < 0.0 || dyR >= ${H}(uniforms.Dy_shape[${j}]) || fract(dyR) > 0.0 ||
                  wRPerm < 0) {
                continue;
              }
              let idyR: u32 = u32(dyR);
              var wC: u32 = 0;
              if (uniforms.dilations.y == 1) {
                // Minimum wC >= 0 that satisfies (dyCCorner + wC) % (uniforms.strides.y) == 0
                wC = u32(((dyCCorner + i32(uniforms.strides.y) - 1) / i32(uniforms.strides.y)) * i32(uniforms.strides.y) - dyCCorner);
              }
              for (; wC < uniforms.effective_filter_dims.y; wC = wC + 1) {
                if (wC % uniforms.dilations.y != 0) {
                  continue;
                }
                let dyC = (${H}(dyCCorner) + ${H}(wC)) / ${H}(uniforms.strides.y);
                let wCPerm = uniforms.filter_dims.y - 1 - wC / uniforms.dilations.y;
                if (dyC < 0.0 || dyC >= ${H}(uniforms.Dy_shape[${de}]) ||
                    fract(dyC) > 0.0 || wCPerm < 0) {
                  continue;
                }
                let idyC: u32 = u32(dyC);
                var inputChannel = groupId * uniforms.input_channels_per_group;
                ${c?`
                var x_offset = ${ne.indicesToOffset(`${ne.type.indices}(batch, idyR, idyC, inputChannel)`)} / ${h};
                var w_offset = ${L.indicesToOffset(`${L.type.indices}(wRPerm, wCPerm, inputChannel, wOutChannel)`)} / ${_};
                  `:""}
                for (var d2: u32 = 0; d2 < uniforms.input_channels_per_group_int; d2 = d2 + ${c?4:h}) {
                  ${pe()}
                  inputChannel = inputChannel + ${c?4:h};
                }
                ${U()}
                wC = wC + uniforms.strides.y - 1;
              }
              wR = wR + uniforms.strides[0] - 1;
            }
            let value = dotProd${i?` + bias[d1 / ${y}]`:""};
            ${X.setByOffset("global_idx","value")};
          `;return`
    ${V.registerUniforms(K).declareVariables(...re,X)}
      ${V.mainStart()}
      ${V.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")};
    ${ie}}`};return{name:"ConvTranspose2D",shaderCache:{hint:`${t.cacheKey};${h}${_}${y}${c}${b}`,inputDependencies:w},getRunData:()=>({dispatchGroup:{x:$[0],y:$[1],z:$[2]},outputs:[{dims:r?r(n):n,dataType:e[0].dataType}],programUniforms:x}),getShaderSource:P}}}),ab=q(()=>{"use strict";nb(),lr(),Gt(),Al=(e,t,r,i,n,s)=>(e-1)*t+r+(i-1)*n+1-s,Ol=(e,t,r,i,n)=>{let s=Math.floor(e/2);t==="SAME_UPPER"?(r[i]=s,r[n]=e-s):t==="SAME_LOWER"&&(r[i]=e-s,r[n]=s)},Bl=(e,t,r,i,n,s,a,u,l,d)=>{let h=e.length-2,c=d.length===0;l.length<h&&l.push(...Array(h-l.length).fill(0));let f=e[0],b=t[u?3:1]*n;for(let y=0,_=e.length-h-(u?1:0);y<h;++y,++_){let k=e[_],$=c?k*a[y]:d[y],w=Al(k,a[y],s[y],t[_],r[y],$);Ol(w,i,s,y,y+h),c&&d.push(a[y]*(k-1)+l[y]+(t[_]-1)*r[y]+1-s[y]-s[y+h])}d.splice(0,0,f),d.splice(u?3:1,0,b)},zn=(e,t)=>{let r=e.kernelShape.slice();if(e.kernelShape.length===0||e.kernelShape.reduce((c,f)=>c*f,1)===0){r.length=0;for(let c=2;c<t[1].dims.length;++c)r.push(t[1].dims[c])}let i=e.format==="NHWC";r.splice(0,0,t[1].dims[0]),r.splice(i?3:1,0,t[1].dims[1]);let n=e.pads.slice(),s=e.outputShape.slice(),a=e.outputPadding.slice(),u=t[0].dims,l=e.dilations.slice();if(l.reduce((c,f)=>c+f,0)===0){let c=t[0].dims.length-2;l=new Array(c).fill(1)}let d=e.strides.slice();if(d.reduce((c,f)=>c+f,0)===0){let c=t[0].dims.length-2;d=new Array(c).fill(1)}Bl(u,r,l,e.autoPad,e.group,n,d,i,a,s);let h=Object.assign({},e);return Object.assign(h,{kernelShape:r,pads:n,outputPadding:a,outputShape:s,dilations:l,strides:d}),h},Zh=e=>{let t=Na(e),r=e.format,i=["NOTSET","VALID","SAME_UPPER","SAME_LOWER"][typeof e.autoPad>"u"?0:e.autoPad],n=e.dilations,s=e.group??1,a=e.kernelShape,u=e.pads,l=e.strides,d=e.wIsConst(),h=e.outputPadding,c=e.outputShape;return{autoPad:i,format:r,dilations:n,group:s,kernelShape:a,outputPadding:h,outputShape:c,pads:u,strides:l,wIsConst:d,...t,cacheKey:`${e.format};${t.activation};`}},Ml=(e,t)=>{if(!e||e.length!==2&&e.length!==3)throw new Error("Conv requires 2 or 3 inputs");if(e[0].dims.length!==4&&e[0].dims.length!==3)throw new Error("currently only support 2-dimensional conv");if(e[0].dims.length!==e[1].dims.length)throw new Error("filter does not have same dimension as input");let r=e[0].dims[t.format==="NHWC"?e[0].dims.length-1:1],i=e[1].dims[0];if(r!==i)throw new Error("FILTER_IN_CHANNEL should be equal to DATA_CHANNEL");let n=e[1].dims[1]*t.group;if(e.length===3&&(e[2].dims.length!==1||e[2].dims[0]!==n))throw new Error("invalid bias");let s=e[0].dims.length-2;if(t.dilations.reduce((a,u)=>a+u,0)>0&&t.dilations.length!==s)throw new Error(`dilations should be ${s}D`);if(t.strides.reduce((a,u)=>a+u,0)>0&&t.strides.length!==s)throw new Error(`strides should be ${s}D`);if(t.pads.reduce((a,u)=>a+u,0)>0&&t.pads.length!==s*2)throw new Error(`pads should be ${s*2}D`);if(t.outputPadding.length!==s&&t.outputPadding.length!==0)throw new Error(`output_padding should be ${s}D`);if(t.kernelShape.reduce((a,u)=>a+u,0)>0&&t.kernelShape.length!==0&&t.kernelShape.length!==e[1].dims.length-2)throw new Error("invalid kernel shape");if(t.outputShape.length!==0&&t.outputShape.length!==e[0].dims.length-2)throw new Error("invalid output shape")},Cn=(e,t,r,i)=>{let n=e.kernelCustomData.wT??e.compute(Xe(t[1],[2,3,0,1]),{inputs:[1],outputs:[r.wIsConst?-2:-1]})[0];r.wIsConst&&!e.kernelCustomData.wT&&(e.kernelCustomData.wT=n);let s=[t[0],n];t.length===3&&s.push(t[2]),e.compute(Kh(s,r,i),{inputs:s})},Rl=(e,t)=>{let r=t.format==="NHWC",i=[e.inputs[0].reshape(r?[e.inputs[0].dims[0],1,e.inputs[0].dims[1],e.inputs[0].dims[2]]:[e.inputs[0].dims[0],e.inputs[0].dims[1],1,e.inputs[0].dims[2]]),e.inputs[1].reshape([e.inputs[1].dims[0],e.inputs[1].dims[1],1,e.inputs[1].dims[2]])];e.inputs.length===3&&i.push(e.inputs[2]);let n=t.kernelShape;(n.length===0||n[0]===0)&&(n=[e.inputs[1].dims[2]]);let s=t.dilations;(s.length===0||s[0]===0)&&(s=[1]);let a=t.strides;(a.length===0||a[0]===0)&&(a=[1]);let u=t.pads;u.length===0&&(u=[0,0]),u=[0,u[0],0,u[1]],a=[1].concat(a),s=[1].concat(s),n=[1].concat(n);let l=t.outputPadding;l=[0].concat(l);let d=zn({...t,pads:u,strides:a,dilations:s,kernelShape:n,outputPadding:l},i);Cn(e,i,d,h=>r?[h[0],h[2],h[3]]:[h[0],h[1],h[3]])},Yh=(e,t)=>{if(Ml(e.inputs,t),e.inputs[0].dims.length===3)Rl(e,t);else{let r=zn(t,e.inputs);Cn(e,e.inputs,r)}}}),sb=q(()=>{"use strict";ae(),ue(),Re(),le(),Nl=(e,t,r,i)=>{let n=R.size(t),s=t.length,a=N("input",e,s),u=Q("output",e,s),l=r.dataType===6?r.getInt32Array()[0]:Number(r.getBigInt64Array()[0]),d=R.normalizeAxis(l,s),h=c=>{let f=` i32(${a.indicesGet("inputIndices","uniforms.axis")}) `,b=ee("uniforms.input_shape","uniforms.axis",s),y=i.reverse?f+(i.exclusive?" + 1":""):"0",_=i.reverse?b:f+(i.exclusive?"":" + 1");return`
                ${c.registerUniform("outputSize","u32").registerUniform("axis","u32").declareVariables(a,u)}
                ${c.mainStart()}
                  ${c.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
                  var inputIndices = ${u.offsetToIndices("global_idx")};
                  var sum = ${u.type.value}(0);
                  let first : i32 = ${y};
                  let last : i32 = ${_};
                  for (var i : i32 = first; i < last; i++) {
                    ${a.indicesSet("inputIndices","uniforms.axis","u32(i)")};
                    sum = sum + ${a.getByIndices("inputIndices")};
                  }
                  ${u.setByOffset("global_idx","sum")};
                }`};return{name:"CumSum",shaderCache:{hint:i.cacheKey,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:t,dataType:e}],dispatchGroup:{x:Math.ceil(n/64)},programUniforms:[{type:12,data:n},{type:12,data:d},...te(t,t)]}),getShaderSource:h}},Xh=(e,t)=>{let r=e.inputs[0].dims,i=e.inputs[0].dataType,n=e.inputs[1];e.compute(Nl(i,r,n,t),{inputs:[0]})},Qh=e=>{let t=e.exclusive===1,r=e.reverse===1;return $e({exclusive:t,reverse:r})}}),ob=q(()=>{"use strict";ae(),ue(),Re(),le(),Dl=e=>{if(!e||e.length!==1)throw new Error("DepthToSpace requires 1 input.");if(e[0].dims.length!==4)throw new Error("DepthToSpace requires 4D input.")},Pl=(e,t,r,i)=>{let n=[];n.push(`fn perm(i: ${i.type.indices}) -> ${r.type.indices} {
    var a: ${r.type.indices};`);for(let s=0;s<t;++s)n.push(r.indicesSet("a",e[s],`i[${s}]`));return n.push("return a;}"),n.join(`
`)},Ul=(e,t)=>{let r,i,n,s,a,u,l=t.format==="NHWC",d=t.blocksize,h=t.mode==="DCR";l?([r,i,n,s]=e.dims,a=h?[r,i,n,d,d,s/d**2]:[r,i,n,s/d**2,d,d],u=h?[0,1,3,2,4,5]:[0,1,4,2,5,3]):([r,i,n,s]=[e.dims[0],e.dims[2],e.dims[3],e.dims[1]],a=h?[r,d,d,s/d**2,i,n]:[r,s/d**2,d,d,i,n],u=h?[0,3,4,1,5,2]:[0,1,4,2,5,3]);let c=e.reshape(a),f=c.dims.length,b=e.dataType,y=N("a",b,f),_=Q("output",b,f),k=$=>`
  ${$.registerUniform("output_size","u32").declareVariables(y,_)}

  ${Pl(u,f,y,_)}

  ${$.mainStart()}
    ${$.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let indices = ${_.offsetToIndices("global_idx")};
    let aIndices = perm(indices);

    ${_.setByOffset("global_idx",y.getByIndices("aIndices"))}
  }`;return{name:"DepthToSpace",shaderCache:{hint:`${e.dims};${t.blocksize};${t.mode}`,inputDependencies:["rank"]},getRunData:$=>{let w=l?[r,i*d,n*d,s/d**2]:[r,s/d**2,i*d,n*d],I=R.size(w),S=c.dims,T=R.sortBasedOnPerm(S,u);return{outputs:[{dims:w,dataType:$[0].dataType}],dispatchGroup:{x:Math.ceil(I/64)},programUniforms:[{type:12,data:I},...te(S,T)]}},getShaderSource:k}},Jh=(e,t)=>{Dl(e.inputs),e.compute(Ul(e.inputs[0],t))},ef=e=>$e({blocksize:e.blocksize,mode:e.mode,format:e.format})}),ub=q(()=>{"use strict";ae(),ue(),Re(),le(),Tt=256,zr=512,fi=2*Math.PI,An=e=>{let t=[],r=e;for(let i of[4,2,3,5])for(;r%i===0;)t.push(i),r/=i;return r===1?t:void 0},Dt=e=>{let t=e.toPrecision(9);return/[.eE]/.test(t)?t:`${t}.0`},ql=(e,t,r,i,n)=>{let s=r/e,a=zr-i,u=d=>`smem[${a}u + base + ${d*t}u]`,l=`  for (var t = local_idx; t < ${s}u; t += ${Tt}u) {
`;l+=`    let twiddleIndex = t % ${t}u;
    let angleUnit = f32(twiddleIndex);
`,l+=`    var leg: array<vec2<f32>, 5>;
`;for(let d=0;d<e;d++){let h=`${i}u + t + ${d*s}u`;if(d===0)l+=`    leg[0] = smem[${h}];
`;else{let c=n*fi*d/(e*t);l+=`    { let a = ${Dt(c)} * angleUnit; leg[${d}] = cmul(smem[${h}], vec2<f32>(cos(a), sin(a))); }
`}}if(l+=`    let base = (t / ${t}u) * ${t*e}u + twiddleIndex;
`,e===2)l+=`    ${u(0)} = leg[0] + leg[1];
    ${u(1)} = leg[0] - leg[1];
`;else if(e===4){let d=n<0?"vec2<f32>(oddDiff.y, -oddDiff.x)":"vec2<f32>(-oddDiff.y, oddDiff.x)";l+=`    let evenSum = leg[0] + leg[2]; let evenDiff = leg[0] - leg[2];
`,l+=`    let oddSum = leg[1] + leg[3]; let oddDiff = leg[1] - leg[3];
`,l+=`    let oddRot = ${d};
`,l+=`    ${u(0)} = evenSum + oddSum;
    ${u(1)} = evenDiff + oddRot;
`,l+=`    ${u(2)} = evenSum - oddSum;
    ${u(3)} = evenDiff - oddRot;
`}else for(let d=0;d<e;d++){let h=["leg[0]"];for(let c=1;c<e;c++){let f=n*fi*(c*d)/e,b=Dt(Math.cos(f)),y=Dt(Math.sin(f));h.push(`vec2<f32>(leg[${c}].x*${b} - leg[${c}].y*${y}, leg[${c}].x*${y} + leg[${c}].y*${b})`)}l+=`    ${u(d)} = ${h.join(" + ")};
`}return`${l}  }
  workgroupBarrier();
`},Ll=(e,t,r)=>{let i="",n=1,s=0;for(let a of e)i+=ql(a,n,t,s,r),n*=a,s=zr-s;return{code:i,resultOffset:s}},Wl=(e,t,r,i,n)=>{let s=e.dims,a=s.length,u=s[a-1],l=s[t],d=r&&i?(l-1)*2:l;n!==void 0&&(d=n);let h=r&&i?1:2,c=i&&!r?Math.floor(d/2)+1:d,f=s.slice();f[t]=c,f[a-1]=h;let b=1;for(let _=t+1;_<a-1;_++)b*=s[_];let y=R.size(s)/u/l;return{dataType:e.dataType,outputDims:f,length:d,signalLength:l,inner:b,batch:y,inputComponents:u,outputComponents:h,outputLength:c,inverse:r,onesided:i}},On=(e,t)=>[t,e.length,e.inputComponents,e.outputComponents,e.inverse,e.onesided].join(";"),Bn=e=>[{type:12,data:e.batch},{type:12,data:e.signalLength},{type:12,data:e.inner},{type:12,data:e.outputLength}],Mn=(e,t,r)=>e.registerUniform("batch","u32").registerUniform("signalLength","u32").registerUniform("inner","u32").registerUniform("outputLength","u32").declareVariables(t,r),Vl=e=>{let{dataType:t,length:r,inputComponents:i,outputComponents:n,inverse:s,onesided:a}=e,u=Le(t),l=s?1:-1,d=s?1/r:1,h=An(r),c=f=>{let b=N("x",t,[1]),y=Q("y",t,[1]),_=T=>{let C=`inBase + (${T}) * uniforms.inner * ${i}u`,A=`f32(${b.getByOffset(C)})`,x=i===2?`f32(${b.getByOffset(`${C} + 1u`)})`:"0.0";return`vec2<f32>(${A}, ${x})`},k;if(s&&a){let T=Math.floor(r/2)+1,C=r%2===0?`select(provided, provided - 1u, provided == ${T}u)`:"provided";k=`
    let provided = min(uniforms.signalLength, ${T}u);
    for (var i = local_idx; i < ${r}u; i += ${Tt}u) {
      if (i < provided) { smem[i] = ${_("i")}; } else { smem[i] = vec2<f32>(0.0); }
    }
    workgroupBarrier();
    for (var k = local_idx + 1u; k < ${C}; k += ${Tt}u) {
      let h = smem[k];
      smem[${r}u - k] = vec2<f32>(h.x, -h.y);
    }
    workgroupBarrier();`}else k=`
    let loadCount = min(uniforms.signalLength, ${r}u);
    for (var i = local_idx; i < ${r}u; i += ${Tt}u) {
      if (i < loadCount) { smem[i] = ${_("i")}; } else { smem[i] = vec2<f32>(0.0); }
    }
    workgroupBarrier();`;let{code:$,resultOffset:w}=Ll(h,r,l),I=d===1?`smem[${w}u + i]`:`smem[${w}u + i] * ${Dt(d)}`,S=n===2?y.setByOffset("off + 1u",`${u}(v.y)`):"";return`
  ${Mn(f,b,y)}
  var<workgroup> smem: array<vec2<f32>, ${2*zr}>;
  fn cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
    return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  }
  ${f.mainStart(Tt)}
    let row = workgroup_index;
    if (row >= uniforms.batch) { return; }
    let outer = row / uniforms.inner;
    let within = row % uniforms.inner;
    let inBase = (outer * uniforms.signalLength * uniforms.inner + within) * ${i}u;
    let outBase = (outer * uniforms.outputLength * uniforms.inner + within) * ${n}u;
    ${k}
${$}    for (var i = local_idx; i < uniforms.outputLength; i += ${Tt}u) {
      let v = ${I};
      let off = outBase + i * uniforms.inner * ${n}u;
      ${y.setByOffset("off",`${u}(v.x)`)}
      ${S}
    }
  }`};return{name:"DFT",shaderCache:{hint:On(e,"fft"),inputDependencies:["type"]},getShaderSource:c,getRunData:()=>({outputs:[{dims:e.outputDims,dataType:t}],programUniforms:Bn(e),dispatchGroup:{x:e.batch}})}},Gl=e=>{let{dataType:t,length:r,inputComponents:i,outputComponents:n,inverse:s,onesided:a}=e,u=Le(t),l=s?1:-1,d=s?1/r:1,h=c=>{let f=N("x",t,[1]),b=Q("y",t,[1]),y=I=>{let S=`inBase + (${I}) * uniforms.inner * ${i}u`,T=`f32(${f.getByOffset(S)})`,C=i===2?`f32(${f.getByOffset(`${S} + 1u`)})`:"0.0";return`vec2<f32>(${T}, ${C})`},_=s&&a?`fn spectrum(inBase: u32, k: u32) -> vec2<f32> {
    let provided = min(uniforms.signalLength, ${Math.floor(r/2)+1}u);
    if (k < provided) { return ${y("k")}; }
    let m = ${r}u - k;
    if (m < provided) {
      let h = ${y("m")};
      return vec2<f32>(h.x, -h.y);
    }
    return vec2<f32>(0.0, 0.0);
  }`:`fn spectrum(inBase: u32, n: u32) -> vec2<f32> {
    if (n < uniforms.signalLength) { return ${y("n")}; }
    return vec2<f32>(0.0, 0.0);
  }`,k=`
      let angle = ${Dt(l*fi)} * f32(knMod) / ${Dt(r)};
      acc += cmul(spectrum(inBase, n), vec2<f32>(cos(angle), sin(angle)));
      knMod += k;
      if (knMod >= ${r}u) { knMod -= ${r}u; }`,$=n===2?b.setByOffset("off + 1u",`${u}(v.y)`):"",w=d===1?"acc":`acc * ${Dt(d)}`;return`
  ${Mn(c,f,b)}
  fn cmul(a: vec2<f32>, b: vec2<f32>) -> vec2<f32> {
    return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
  }
  ${_}
  ${c.mainStart(Tt)}
    let row = workgroup_index;
    if (row >= uniforms.batch) { return; }
    let outer = row / uniforms.inner;
    let within = row % uniforms.inner;
    let inBase = (outer * uniforms.signalLength * uniforms.inner + within) * ${i}u;
    let outBase = (outer * uniforms.outputLength * uniforms.inner + within) * ${n}u;
    for (var k = local_idx; k < uniforms.outputLength; k += ${Tt}u) {
      var acc = vec2<f32>(0.0, 0.0);
      var knMod = 0u;
      for (var n = 0u; n < ${r}u; n++) {${k}
      }
      let v = ${w};
      let off = outBase + k * uniforms.inner * ${n}u;
      ${b.setByOffset("off",`${u}(v.x)`)}
      ${$}
    }
  }`};return{name:"DFT",shaderCache:{hint:On(e,"direct"),inputDependencies:["type"]},getShaderSource:h,getRunData:()=>({outputs:[{dims:e.outputDims,dataType:t}],programUniforms:Bn(e),dispatchGroup:{x:e.batch}})}},Rn=e=>{if(!e||e.dataType===0)return;if(R.size(e.dims)!==1)throw new Error("DFT optional scalar inputs must have exactly 1 element.");if(e.dataType===6)return e.getInt32Array()[0];let t=Number(e.getBigInt64Array()[0]);if(!Number.isSafeInteger(t))throw new Error("DFT optional scalar inputs are out of JavaScript safe integer range.");return t},Hl=e=>{if(!e||e.length<1)throw new Error("DFT requires at least 1 input.");let t=e[0].dims;if(t.length<2)throw new Error("DFT input must have at least 2 dimensions.");let r=t[t.length-1];if(r!==1&&r!==2)throw new Error("DFT input's innermost dimension must be 1 (real) or 2 (complex).")},tf=(e,t)=>{Hl(e.inputs);let r=e.inputs[0],i=r.dims.length,n=t.inverse!==0,s=t.onesided!==0,a=Rn(e.inputs[1]);if(a!==void 0&&a<=0)throw new Error("dft_length must be greater than zero.");let u=R.normalizeAxis(Rn(e.inputs[2])??t.axis,i);if(u===i-1)throw new Error("DFT axis must refer to a signal dimension, not the innermost (real/imaginary) dimension.");if(n&&s&&r.dims[i-1]!==2)throw new Error("Inverse one-sided DFT (IRFFT) requires complex-valued input (innermost dimension 2).");let l=Wl(r,u,n,s,a);if(l.length<=0)throw new Error(`Invalid DFT length: ${l.length}`);let d=l.length<=zr&&An(l.length)!==void 0?Vl(l):Gl(l);e.compute(d,{inputs:[0]})},rf=e=>$e({axis:e.axis??1,inverse:e.inverse??0,onesided:e.onesided??0})}),lb=q(()=>{"use strict";ae(),ue(),Re(),le(),mi="[a-zA-Z]|\\.\\.\\.",Cr="("+mi+")+",Nn="^"+Cr+"$",Fl="("+Cr+",)*"+Cr,jl="^"+Fl+"$",Kl=class{constructor(e=-1){this.symbolToIndices=new Map,this.inputIndex=e}addSymbol(e,t){let r=this.symbolToIndices.get(e);r===void 0?r=[t]:r.push(t),this.symbolToIndices.set(e,r)}},Zl=class{constructor(e,t){this.equation=t,this.hasEllipsis=!1,this.symbolToInfo=new Map,this.lhs=new Array,this.outputDims=[];let[r,i]=t.includes("->")?t.split("->",2):[t,""];if(!r.match(RegExp(jl)))throw new Error("Invalid LHS term");if(r.split(",").forEach((n,s)=>{let a=e[s].dims.slice();if(!n.match(RegExp(Nn)))throw new Error("Invalid LHS term");let u=this.processTerm(n,!0,a,s);this.lhs.push(u)}),i==="")i+=[...this.symbolToInfo.entries()].filter(([n,s])=>s.count===1||n==="...").map(([n])=>n).join("");else if(!i.match(RegExp(Cr)))throw new Error("Invalid RHS");i.match(RegExp(mi,"g"))?.forEach(n=>{if(n==="...")this.outputDims=this.outputDims.concat(this.ellipsisDims);else{let s=this.symbolToInfo.get(n);if(s===void 0)throw new Error("Invalid RHS symbol");this.outputDims.push(s.dimValue)}}),this.rhs=this.processTerm(i,!1,this.outputDims)}addSymbol(e,t,r){let i=this.symbolToInfo.get(e);if(i!==void 0){if(i.dimValue!==t&&i.count!==1)throw new Error("Dimension mismatch");i.count++,i.inputIndices.push(r)}else i={count:1,dimValue:t,inputIndices:[r]};this.symbolToInfo.set(e,i)}processTerm(e,t,r,i=-1){let n=r.length,s=!1,a=[],u=0;if(!e.match(RegExp(Nn))&&!t&&e!=="")throw new Error("Invalid LHS term");let l=e.match(RegExp(mi,"g")),d=new Kl(i);return l?.forEach((h,c)=>{if(h==="..."){if(s)throw new Error("Only one ellipsis is allowed per input term");s=!0;let f=n-l.length+1;if(f<0)throw new Error("Ellipsis out of bounds");if(a=r.slice(u,u+f),this.hasEllipsis){if(this.ellipsisDims.length!==a.length||this.ellipsisDims.toString()!==a.toString())throw new Error("Ellipsis dimensions mismatch")}else if(t)this.hasEllipsis=!0,this.ellipsisDims=a;else throw new Error("Ellipsis must be specified in the LHS");for(let b=0;b<a.length;b++){let y=String.fromCharCode(48+b);d.addSymbol(y,c+b),this.addSymbol(y,r[u++],i)}}else d.addSymbol(h,c+(this.hasEllipsis?this.ellipsisDims.length-1:0)),this.addSymbol(h,r[u++],i)}),d}},Dn=e=>e+"_max",Yl=(e,t,r,i)=>{let n=e.map(d=>d.length).map((d,h)=>N(`input${h}`,t,d)),s=R.size(i),a=Q("output",t,i.length),u=[...r.symbolToInfo.keys()].filter(d=>!r.rhs.symbolToIndices.has(d)),l=d=>{let h=[],c="var prod = 1.0;",f="var sum = 0.0;",b="sum += prod;",y=[],_=[],k=[],$=[],w=r.symbolToInfo.size===r.rhs.symbolToIndices.size;r.symbolToInfo.forEach((S,T)=>{if(r.rhs.symbolToIndices.has(T)){let C=r.rhs.symbolToIndices.get(T)?.[0];C!==void 0&&r.lhs.forEach((A,x)=>{if(S.inputIndices.includes(x)){let P=A.symbolToIndices.get(T);if(P===void 0)throw new Error("Invalid symbol error");P.forEach(V=>{h.push(`${n[x].indicesSet(`input${x}Indices`,V,a.indicesGet("outputIndices",C))}`)})}})}else r.lhs.forEach((C,A)=>{if(S.inputIndices.includes(A)){let x=C.symbolToIndices.get(T);if(x===void 0)throw new Error("Invalid symbol error");x.forEach(P=>{y.push(`${n[A].indicesSet(`input${A}Indices`,P,`${T}`)}`)}),$.push(`prod *= ${n[A].getByIndices(`input${A}Indices`)};`)}}),_.push(`for(var ${T}: u32 = 0; ${T} < uniforms.${Dn(T)}; ${T}++) {`),k.push("}")});let I=w?[...h,`let sum = ${n.map((S,T)=>S.getByIndices(`input${T}Indices`)).join(" * ")};`]:[...h,f,..._,...y,c,...$,b,...k];return`
            ${d.registerUniforms(u.map(S=>({name:`${Dn(S)}`,type:"u32"}))).registerUniform("outputSize","u32").declareVariables(...n,a)}

            ${d.mainStart()}
            ${d.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
            var outputIndices = ${a.offsetToIndices("global_idx")};
            ${n.map((S,T)=>`var input${T}Indices: ${n[T].type.indices};`).join(`
`)}
            ${I.join(`
`)};
            ${a.setByOffset("global_idx","sum")};
          }`};return{name:"Einsum",shaderCache:{hint:r.equation,inputDependencies:e.map(()=>"rank")},getRunData:()=>{let d=u.filter(c=>r.symbolToInfo.has(c)).map(c=>({type:12,data:r.symbolToInfo.get(c)?.dimValue||0}));d.push({type:12,data:s});let h=e.map((c,f)=>[...te(c)]).reduce((c,f)=>c.concat(f),d);return h.push(...te(i)),{outputs:[{dims:i,dataType:t}],dispatchGroup:{x:Math.ceil(s/64)},programUniforms:h}},getShaderSource:l}},nf=(e,t)=>{let r=new Zl(e.inputs,t.equation),i=r.outputDims,n=e.inputs.map((s,a)=>s.dims);e.compute(Yl(n,e.inputs[0].dataType,r,i))},af=e=>{let t=e.equation.replace(/\s+/g,"");return $e({equation:t})}}),db=q(()=>{"use strict";ae(),ue(),le(),Xl=e=>{if(!e||e.length!==2)throw new Error("Expand requires 2 input.");let t=e[0].dims,r=Array.from(e[1].getBigInt64Array(),Number),i=r.length<t.length?0:r.length-t.length,n=t.length<r.length?0:t.length-r.length;for(;i<r.length&&n<t.length;++i,++n)if(r[i]!==t[n]&&r[i]!==1&&t[n]!==1)throw new Error("Expand requires shape to be broadcastable to input")},Pn=(e,t)=>{let r=e.length-t.length,i=[];for(let n=0;n<r;++n)i.push(e[n]);for(let n=0;n<t.length;++n)i.push(t[n]===1?e[n+r]:t[n]);return i},Ql=(e,t)=>e.length>t.length?Pn(e,t):Pn(t,e),Jl=e=>{let t=e[0].dims,r=Array.from(e[1].getBigInt64Array(),Number),i=Ql(t,r),n=e[0].dataType,s=n===9||R.size(t)===1,a=n===9||t.length>0&&t[t.length-1]%4===0?4:1,u=s||i.length>0&&i[i.length-1]%4===0?4:1,l=Math.ceil(R.size(i)/u),d=c=>{let f=N("input",n,t.length,a),b=Q("output",n,i.length,u),y;if(n===9){let _=(k,$,w="")=>`
          let outputIndices${$} = ${b.offsetToIndices(`outputOffset + ${$}u`)};
          let offset${$} = ${f.broadcastedIndicesToOffset(`outputIndices${$}`,b)};
          let index${$} = offset${$} / 4u;
          let component${$} = offset${$} % 4u;
          ${k}[${$}] = ${w}(${f.getByOffset(`index${$}`)}[component${$}]);
        `;y=`
        let outputOffset = global_idx * ${u};
        var data = vec4<u32>(0);
        ${_("data",0,"u32")}
        ${_("data",1,"u32")}
        ${_("data",2,"u32")}
        ${_("data",3,"u32")}
        ${b.setByOffset("global_idx","data")}
      }`}else y=`
        let outputIndices = ${b.offsetToIndices(`global_idx * ${u}`)};
        let inputOffset = ${f.broadcastedIndicesToOffset("outputIndices",b)};
        let data = ${b.type.value}(${f.getByOffset(`inputOffset / ${a}`)});
        ${b.setByOffset("global_idx","data")}
      }`;return`
    ${c.registerUniform("vec_size","u32").declareVariables(f,b)}
    ${c.mainStart()}
    ${c.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}
    ${y}`},h=[{type:12,data:l},...te(t,i)];return{name:"Expand",shaderCache:{hint:`${i.length};${a}${u}`,inputDependencies:["rank"]},getShaderSource:d,getRunData:()=>({outputs:[{dims:i,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:h})}},sf=e=>{Xl(e.inputs),e.compute(Jl(e.inputs),{inputs:[0]})}}),pb=q(()=>{"use strict";ae(),ue(),le(),Ra(),ed=e=>{let t=e[0].dataType,r=R.size(e[0].dims),i=R.size(e[1].dims),n=i%4===0,s=a=>{let u=N("x",t,[1],4),l=N("bias",t,[1],4),d=Q("y",t,[1],4),h=[{name:"output_vec_size",type:"u32"},{name:"bias_size",type:"u32"}],c=b=>`
      let bias${b}_offset: u32 = (global_idx * 4 + ${b}) % uniforms.bias_size;
      let bias${b} = ${l.getByOffset(`bias${b}_offset / 4`)}[bias${b}_offset % 4];`,f=n?`
      let bias = ${l.getByOffset("global_idx % (uniforms.bias_size / 4)")};`:`${c(0)}${c(1)}${c(2)}${c(3)}
      let bias = ${u.type.value}(bias0, bias1, bias2, bias3);`;return`${a.registerUniforms(h).declareVariables(u,l,d)}

    ${da(Le(t))}

    ${a.mainStart(yr)}
      ${a.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_vec_size")}

      let x = ${u.getByOffset("global_idx")};
      ${f}
      let x_in = x + bias;
      ${d.setByOffset("global_idx",pa("x_in"))}
    }`};return{name:"FastGeluWithBias",shaderCache:{hint:`${n}`,inputDependencies:["type","type"]},getShaderSource:s,getRunData:a=>({outputs:[{dims:a[0].dims,dataType:a[0].dataType}],programUniforms:[{type:12,data:Math.ceil(r/4)},{type:12,data:i}],dispatchGroup:{x:Math.ceil(r/yr/4)}})}},of=e=>{e.inputs.length<2||R.size(e.inputs[1].dims)===0?kh(e):e.compute(ed(e.inputs))}}),cb=q(()=>{"use strict";ae(),ue(),Re(),le(),td=e=>{if(!e||e.length!==2)throw new Error("Gather requires 2 inputs.")},rd=(e,t)=>{let r=e[0].dims,i=e[1].dims,n=r.length,s=R.normalizeAxis(t.axis,n),a=r.slice(0);a.splice(s,1,...i);let u=r[s],l=e[0].dataType===9?4:1,d=Math.ceil(R.size(a)/l),h=[{type:12,data:d},{type:6,data:u},{type:12,data:s},...te(e[0].dims,e[1].dims,a)],c=f=>{let b=N("data",e[0].dataType,e[0].dims.length,l),y=N("inputIndices",e[1].dataType,e[1].dims.length),_=Q("output",e[0].dataType,a.length,l),k=w=>{let I=i.length,S=`var indicesIndices${w}  = ${y.type.indices}(0);`;for(let T=0;T<I;T++)S+=`${I>1?`indicesIndices${w}[${T}]`:`indicesIndices${w}`} = ${a.length>1?`outputIndices${w}[uniforms.axis + ${T}]`:`outputIndices${w}`};`;S+=`
          var idx${w} = ${y.getByIndices(`indicesIndices${w}`)};
          if (idx${w} < 0) {
            idx${w} = idx${w} + uniforms.axisDimLimit;
          }
          var dataIndices${w} : ${b.type.indices};
        `;for(let T=0,C=0;T<n;T++)T===s?(S+=`${n>1?`dataIndices${w}[${T}]`:`dataIndices${w}`} = u32(idx${w});`,C+=I):(S+=`${n>1?`dataIndices${w}[${T}]`:`dataIndices${w}`} = ${a.length>1?`outputIndices${w}[${C}]`:`outputIndices${w}`};`,C++);return S},$;if(e[0].dataType===9){let w=(I,S,T="")=>`
          let outputIndices${S} = ${_.offsetToIndices(`outputOffset + ${S}u`)};
          ${k(S)};
          let offset${S} = ${b.indicesToOffset(`dataIndices${S}`)};
          let index${S} = offset${S} / 4u;
          let component${S} = offset${S} % 4u;
          ${I}[${S}] = ${T}(${b.getByOffset(`index${S}`)}[component${S}]);
        `;$=`
        let outputOffset = global_idx * ${l};
        var value = vec4<u32>(0);
        ${w("value",0,"u32")}
        ${w("value",1,"u32")}
        ${w("value",2,"u32")}
        ${w("value",3,"u32")}
        ${_.setByOffset("global_idx","value")}
      `}else $=`
      let outputIndices = ${_.offsetToIndices("global_idx")};
      ${k("")};
      let value = ${b.getByIndices("dataIndices")};
      ${_.setByOffset("global_idx","value")};
      `;return`
      ${f.registerUniform("outputSize","u32").registerUniform("axisDimLimit","i32").registerUniform("axis","u32").declareVariables(b,y,_)}
      ${f.mainStart()}
        ${f.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
        ${$}
      }`};return{name:"Gather",shaderCache:{hint:t.cacheKey,inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:a,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(d/64)},programUniforms:h}),getShaderSource:c}},uf=e=>$e({axis:e.axis}),lf=(e,t)=>{let r=e.inputs;td(r),e.compute(rd(e.inputs,t))}}),hb=q(()=>{"use strict";ae(),ue(),le(),id=(e,t,r,i,n,s,a,u,l)=>{let d=[{type:12,data:s},{type:12,data:i},{type:12,data:n},{type:12,data:r},{type:12,data:a},{type:12,data:u},{type:12,data:l}],h=[s];d.push(...te(t.dims,h));let c=f=>{let b=N("indices_data",t.dataType,t.dims.length),y=Q("input_slice_offsets_data",12,1,1),_=[b,y],k=[{name:"output_size",type:"u32"},{name:"batch_dims",type:"u32"},{name:"input_dims",type:"u32",length:n.length},{name:"sizes_from_slice_dims_data",type:"u32",length:r.length},{name:"num_slices_per_batch",type:"u32"},{name:"input_batch_stride",type:"u32"},{name:"num_slice_dims",type:"u32"}];return`
  ${f.registerUniforms(k).declareVariables(..._)}
  ${f.mainStart()}
    ${f.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let batch_idx = global_idx / uniforms.num_slices_per_batch;
    let base_offset = batch_idx * uniforms.input_batch_stride;

    let slice_indices_base_offset = global_idx * uniforms.num_slice_dims;
    var relative_slice_offset = 0;
    for (var dim_idx = 0u; dim_idx < uniforms.num_slice_dims; dim_idx ++) {
      var index = i32(indices_data[dim_idx + slice_indices_base_offset].x);
      let input_dim_idx = uniforms.batch_dims + dim_idx;
      if (index < 0) {
        ${n.length===1?"index += i32(uniforms.input_dims);":"index += i32(uniforms.input_dims[input_dim_idx]);"}
      }
      ${r.length===1?"relative_slice_offset += index * i32(uniforms.sizes_from_slice_dims_data);":"relative_slice_offset += index * i32(uniforms.sizes_from_slice_dims_data[dim_idx]);"}
    }

    input_slice_offsets_data[global_idx] =  base_offset + u32(relative_slice_offset);
  }`};return e.compute({name:"computeSliceOffsets",shaderCache:{hint:`${n.length}_${r.length}`,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:h,dataType:e.inputs[1].dataType}],dispatchGroup:{x:Math.ceil(s/64)},programUniforms:d}),getShaderSource:c},{inputs:[t],outputs:[-1]})[0]},df=(e,t)=>{let r=e.inputs,i=r[0].dims,n=r[0].dataType,s=r[1].dims,a=s[s.length-1],u=R.sizeToDimension(s,s.length-1),l=R.sizeFromDimension(i,t.batchDims+a),d=R.sizeToDimension(i,t.batchDims),h=R.sizeFromDimension(i,t.batchDims),c=u/d,f=new Array(a),b=l;for(let S=0;S<a;++S)f[a-1-S]=b,b*=i[t.batchDims+a-1-S];let y=id(e,r[1],f,t.batchDims,i,u,c,h,a),_=t.batchDims+a;if(_>i.length)throw new Error("last dimension of indices must not be larger than rank of input tensor");let k=s.slice(0,-1).concat(i.slice(_)),$=R.size(k),w=[{type:12,data:$},{type:12,data:l},...te(r[0].dims,y.dims,k)],I=S=>{let T=N("data",r[0].dataType,r[0].dims.length),C=N("slice_offsets",12,y.dims.length),A=Q("output",r[0].dataType,k.length);return`
          ${S.registerUniform("output_size","u32").registerUniform("slice_size","u32").declareVariables(T,C,A)}
            ${S.mainStart()}
            ${S.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
          let slice_offset = slice_offsets[global_idx / uniforms.slice_size];
          output[global_idx] = data[u32(slice_offset) + global_idx % uniforms.slice_size];
        }`};e.compute({name:"GatherND",shaderCache:{hint:t.cacheKey,inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:k,dataType:n}],dispatchGroup:{x:Math.ceil($/64)},programUniforms:w}),getShaderSource:I},{inputs:[r[0],y]})},pf=e=>({batchDims:e.batch_dims,cacheKey:""})}),fb=q(()=>{"use strict";ae(),ue(),Re(),le(),nd=(e,t)=>{if(e.length<3||e.length>4)throw new Error("GatherBlockQuantized requires 3 or 4 inputs.");let r=R.normalizeAxis(t.quantizeAxis,e[0].dims.length),i=t.blockSize,n=e[0],s=e[2],a=e.length===4?e[3]:void 0;if(s.dims.length!==n.dims.length||!n.dims.map((u,l)=>l===r?Math.ceil(u/i)===s.dims[l]:u===s.dims[l]).reduce((u,l)=>u&&l,!0))throw new Error("Scales must have the same rank as the input tensor and the dims should match except on gatherAxis.");if(a){if(a.dataType!==n.dataType)throw new Error("Zero point must have the same data type as the input tensor.");if(a.dims.length!==s.dims.length||!a.dims.map((u,l)=>u===s.dims[l]).reduce((u,l)=>u&&l,!0))throw new Error("Zero point must have the same rank as the input tensor and the dims should match except on quantizeAxis.")}},ad=(e,t)=>{let r=e[0].dims,i=e[1].dims,n=r.length,s=R.normalizeAxis(t.gatherAxis,n),a=R.normalizeAxis(t.quantizeAxis,n),u=r.slice(0);u.splice(s,1,...i);let l=R.size(u),d=e[2].dataType,h=e[0].dataType===22,c=[{type:12,data:l},{type:12,data:a},{type:12,data:s},{type:12,data:t.blockSize},...te(...e.map((b,y)=>b.dims),u)],f=b=>{let y=N("data",e[0].dataType,e[0].dims.length),_=N("inputIndices",e[1].dataType,e[1].dims.length),k=N("scales",e[2].dataType,e[2].dims.length),$=e.length>3?N("zeroPoint",e[3].dataType,e[3].dims.length):void 0,w=Q("output",d,u.length),I=[y,_,k];$&&I.push($);let S=[{name:"output_size",type:"u32"},{name:"quantize_axis",type:"u32"},{name:"gather_axis",type:"u32"},{name:"block_size",type:"u32"}];return`
        ${b.registerUniforms(S).declareVariables(...I,w)}
        ${b.mainStart()}
        let output_indices = ${w.offsetToIndices("global_idx")};
        var indices_indices = ${_.type.indices}(0);
        ${i.length>1?`
          for (var i: u32 = 0; i < ${i.length}; i++) {
            let index = ${w.indicesGet("output_indices","uniforms.gather_axis + i")};
            ${_.indicesSet("indices_indices","i","index")};
          }`:`indices_indices = ${w.indicesGet("output_indices","uniforms.gather_axis")};`};
        var data_indices = ${y.type.indices}(0);
        for (var i: u32 = 0; i < uniforms.gather_axis; i++) {
          let index = ${w.indicesGet("output_indices","i")};
          ${y.indicesSet("data_indices","i","index")};
        }
        var index_from_indices = ${_.getByIndices("indices_indices")};
        if (index_from_indices < 0) {
          index_from_indices += ${r[s]};
        }
        ${y.indicesSet("data_indices","uniforms.gather_axis","u32(index_from_indices)")};
        for (var i = uniforms.gather_axis + 1; i < ${u.length}; i++) {
          let index = ${w.indicesGet("output_indices",`i + ${i.length} - 1`)};
          ${y.indicesSet("data_indices","i","index")};
        }
        let data_offset = ${y.indicesToOffset("data_indices")};
        let data_index = data_offset % 8;
        // Convert 4-bit packed data to 8-bit packed data.
        let packed_4bit_quantized_data = ${y.getByOffset("data_offset / 8")};
        let packed_8bit_quantized_data = (packed_4bit_quantized_data >> (4 * (data_index % 2))) & 0x0f0f0f0f;
        let quantized_data_vec = ${h?"unpack4xI8":"unpack4xU8"}(u32(packed_8bit_quantized_data));
        let quantized_data = quantized_data_vec[data_index / 2];
        var scale_indices = data_indices;
        let quantize_axis_index = ${k.indicesGet("data_indices","uniforms.quantize_axis")} / uniforms.block_size;
        ${k.indicesSet("scale_indices","uniforms.quantize_axis","quantize_axis_index")};
        var scale = ${k.getByIndices("scale_indices")};
        ${$?`
              let zero_point_indices = scale_indices;
              let zero_point_offset = ${$.indicesToOffset("zero_point_indices")};
              let zero_point_index = zero_point_offset % 8;
              let packed_4bit_zero_points = ${$.getByOffset("zero_point_offset / 8")};
              let packed_8bit_zero_points = (packed_4bit_zero_points >> (4 * (zero_point_index % 2))) & 0x0f0f0f0f;
              let zero_point_vec = ${h?"unpack4xI8":"unpack4xU8"}(u32(packed_8bit_zero_points));
              let zero_point = zero_point_vec[zero_point_index / 2];`:"var zero_point = 0"};
        let dequantized_data = ${Le(d)}(quantized_data - zero_point) * scale;
        ${w.setByOffset("global_idx","dequantized_data")};
    }`};return{name:"GatherBlockQuantized",shaderCache:{hint:`${t.cacheKey};${e.filter((b,y)=>y!==1).map(b=>b.dims.join("_")).join(";")}`,inputDependencies:Array.from({length:e.length},(b,y)=>"rank")},getRunData:()=>({outputs:[{dims:u,dataType:d}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:c}),getShaderSource:f}},cf=(e,t)=>{let r=e.inputs;nd(r,t),e.compute(ad(e.inputs,t))},hf=e=>$e({blockSize:e.blockSize,gatherAxis:e.gatherAxis,quantizeAxis:e.quantizeAxis})}),mb=q(()=>{"use strict";ae(),ue(),Re(),le(),sd=e=>{if(!e||e.length!==2)throw new Error("GatherElements requires 2 inputs.");if(e[0].dims.length<1)throw new Error("GatherElements requires that the data input be rank >= 1.");if(e[0].dims.length!==e[1].dims.length)throw new Error(`GatherElements requires that the data input and
                     indices input tensors be of same rank.`)},od=(e,t)=>{let r=e[0].dims,i=e[0].dataType,n=r.length,s=e[1].dims,a=e[1].dataType,u=R.normalizeAxis(t.axis,n),l=r[u],d=s.slice(0),h=R.size(d),c=N("input",i,n),f=N("indicesInput",a,s.length),b=Q("output",i,d.length),y=[{type:12,data:h},{type:6,data:l},{type:12,data:u}];return y.push(...te(r,s,d)),{name:"GatherElements",shaderCache:{inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:d,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(h/64)},programUniforms:y}),getShaderSource:_=>`
      ${_.registerUniform("outputSize","u32").registerUniform("axisDimLimit","i32").registerUniform("axis","u32").declareVariables(c,f,b)}
      ${_.mainStart()}
      ${_.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}

      let outputIndices = ${b.offsetToIndices("global_idx")};

      var idx = ${f.getByOffset("global_idx")};
      if (idx < 0) {
        idx = idx + uniforms.axisDimLimit;
      }
      var inputIndices = ${c.type.indices}(outputIndices);
      ${c.indicesSet("inputIndices","uniforms.axis","u32(idx)")};
      let value = ${c.getByIndices("inputIndices")};

      ${b.setByOffset("global_idx","value")};
  }`}},ff=e=>$e({axis:e.axis}),mf=(e,t)=>{let r=e.inputs;sd(r),e.compute(od(e.inputs,t))}}),gb=q(()=>{"use strict";ae(),ue(),le(),ud=e=>{if(!e)throw new Error("Input is missing");if(e.length<2||e.length>3)throw new Error("Invaid input number.");if(e.length===3&&e[2].dims.length>2)throw new Error("Invalid input shape of C");if(e[0].dataType!==e[1].dataType||e.length===3&&e[0].dataType!==e[2].dataType)throw new Error("Input types are mismatched")},ld=(e,t)=>{let r=e[0].dims.slice(),i=e[1].dims.slice(),[n,s,a]=dc.getShapeOfGemmResult(r,t.transA,i,t.transB,e.length===3?e[2].dims:void 0),u=[n,s];if(!u)throw new Error("Can't use gemm on the given tensors");let l=16,d=Math.ceil(s/l),h=Math.ceil(n/l),c=!0,f=R.size(u),b=[{type:12,data:c?d:f},{type:12,data:n},{type:12,data:s},{type:12,data:a},{type:1,data:t.alpha},{type:1,data:t.beta}],y=["type","type"];e.length===3&&(b.push(...te(e[2].dims)),y.push("rank")),b.push(...te(u));let _=$=>{let w="";t.transA&&t.transB?w="value += a[k * uniforms.M + m] * b[n * uniforms.K + k];":t.transA&&!t.transB?w="value += a[k * uniforms.M + m] * b[k * uniforms.N + n];":!t.transA&&t.transB?w="value += a[m * uniforms.K + k] * b[n * uniforms.K + k];":!t.transA&&!t.transB&&(w="value += a[m * uniforms.K + k] * b[k * uniforms.N + n];");let I=t.alpha===1?"":"value *= uniforms.alpha;",S=N("a",e[0].dataType,e[0].dims),T=N("b",e[1].dataType,e[1].dims),C=S.type.value,A=null,x=[S,T];e.length===3&&(A=N("c",e[2].dataType,e[2].dims.length),x.push(A));let P=Q("output",e[0].dataType,u.length);x.push(P);let V=[{name:"output_size",type:"u32"},{name:"M",type:"u32"},{name:"N",type:"u32"},{name:"K",type:"u32"},{name:"alpha",type:"f32"},{name:"beta",type:"f32"}];return`
  ${$.registerUniforms(V).declareVariables(...x)}

  ${$.mainStart()}
    ${$.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

    let m = global_idx / uniforms.N;
    let n = global_idx % uniforms.N;

    var value = ${C}(0);
    for (var k: u32 = 0u; k < uniforms.K; k++) {
      ${w}
    }

    ${I}
    ${A!=null?`let cOffset = ${A.broadcastedIndicesToOffset("vec2(m, n)",P)}; value += ${C}(uniforms.beta) * ${A.getByOffset("cOffset")};`:""}
    output[global_idx] = value;
  }`},k=$=>{let w=N("a",e[0].dataType,e[0].dims),I=N("b",e[1].dataType,e[1].dims),S=null,T=[w,I];e.length===3&&(S=N("c",e[2].dataType,e[2].dims.length),T.push(S));let C=Q("output",e[0].dataType,u.length);T.push(C);let A=[{name:"num_tile_n",type:"u32"},{name:"M",type:"u32"},{name:"N",type:"u32"},{name:"K",type:"u32"},{name:"alpha",type:"f32"},{name:"beta",type:"f32"}],x="",P="";t.transA&&t.transB?(P=`
      var col = tile_row_start + local_id.x;
      var row = k_start + local_id.y;
      if (col < uniforms.M && row < uniforms.K) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.M + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${w.type.value}(0);
      }

      col = k_start + local_id.x;
      row = tile_col_start + local_id.y;
      if (col < uniforms.K && row < uniforms.N) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.K + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${I.type.value}(0);
      }
      `,x="value += tile_a[k][local_id.y] * tile_b[local_id.x][k];"):t.transA&&!t.transB?(P=`
      var col = tile_row_start + local_id.x;
      var row = k_start + local_id.y;
      if (col < uniforms.M && row < uniforms.K) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.M + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${w.type.value}(0);
      }

      col = tile_col_start + local_id.x;
      row = k_start + local_id.y;
      if (col < uniforms.N && row < uniforms.K) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.N + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${I.type.value}(0);
      }
      `,x="value += tile_a[k][local_id.y] * tile_b[k][local_id.x];"):!t.transA&&t.transB?(P=`
      var col = k_start + local_id.x;
      var row = tile_row_start + local_id.y;
      if (col < uniforms.K && row < uniforms.M) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.K + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${w.type.value}(0);
      }

      col = k_start + local_id.x;
      row = tile_col_start + local_id.y;
      if (col < uniforms.K && row < uniforms.N) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.K + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${I.type.value}(0);
      }
      `,x="value += tile_a[local_id.y][k] * tile_b[local_id.x][k];"):!t.transA&&!t.transB&&(P=`
      var col = k_start + local_id.x;
      var row = tile_row_start + local_id.y;
      if (col < uniforms.K && row < uniforms.M) {
        tile_a[local_id.y][local_id.x] = a[row * uniforms.K + col];
      } else {
        tile_a[local_id.y][local_id.x] = ${w.type.value}(0);
      }

      col = tile_col_start + local_id.x;
      row = k_start + local_id.y;
      if (col < uniforms.N && row < uniforms.K) {
        tile_b[local_id.y][local_id.x] = b[row * uniforms.N + col];
      } else {
        tile_b[local_id.y][local_id.x] = ${I.type.value}(0);
      }
      `,x="value += tile_a[local_id.y][k] * tile_b[k][local_id.x];");let V=t.alpha===1?"":"value *= uniforms.alpha;";return`
  ${$.registerUniforms(A).declareVariables(...T)}
  var<workgroup> tile_a: array<array<${w.type.storage}, ${l}>, ${l}>;
  var<workgroup> tile_b: array<array<${I.type.storage}, ${l}>, ${l}>;
  ${$.mainStart([l,l,1])}
    let tile_col_start = (workgroup_index % uniforms.num_tile_n) * ${l};
    let tile_row_start = (workgroup_index / uniforms.num_tile_n) * ${l};
    let num_tiles = (uniforms.K - 1) / ${l} + 1;
    var k_start = 0u;
    var value = ${C.type.value}(0);
    for (var t: u32 = 0u; t < num_tiles; t++) {
      ${P}
      k_start = k_start + ${l};
      workgroupBarrier();

      for (var k: u32 = 0u; k < ${l}; k++) {
        ${x}
      }
      workgroupBarrier();
    }

    ${V}
    let m = tile_row_start + local_id.y;
    let n = tile_col_start + local_id.x;
    ${S!=null?`let cOffset = ${S.broadcastedIndicesToOffset("vec2(m, n)",C)}; value += ${C.type.value}(uniforms.beta) * ${S.getByOffset("cOffset")};`:""}
    if (m < uniforms.M && n < uniforms.N) {
      output[m * uniforms.N + n] = value;
    }
  }`};return c?{name:"GemmShared",shaderCache:{hint:`${t.cacheKey}`,inputDependencies:y},getRunData:()=>({outputs:[{dims:u,dataType:e[0].dataType}],dispatchGroup:{x:d*h},programUniforms:b}),getShaderSource:k}:{name:"Gemm",shaderCache:{hint:`${t.cacheKey}`,inputDependencies:y},getRunData:()=>({outputs:[{dims:u,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(f/64)},programUniforms:b}),getShaderSource:_}},gf=e=>{let t=e.transA,r=e.transB,i=e.alpha,n=e.beta;return{transA:t,transB:r,alpha:i,beta:n,cacheKey:`${e.transA};${e.transB};${e.alpha===1}`}},yf=(e,t)=>{ud(e.inputs),e.compute(ld(e.inputs,t))}}),yb=q(()=>{"use strict";ae(),ue(),Re(),le(),[vt,Et,Xt,Qt]=[0,1,2,3],dd=e=>{if(e[0].dims.length!==4)throw new Error("only 4-D tensor is supported.");if(e[0].dims.length!==e[1].dims.length)throw new Error("input dimensions must be equal to grid dimensions");if(e[0].dims.length-2!==e[1].dims[e[1].dims.length-1])throw new Error(`last dimension of grid must be equal to ${e[0].dims.length-2}`);if(e[0].dims[0]!==e[1].dims[0])throw new Error("grid batch size must match input batch size")},pd=`
  fn gs_get_cubic_coeffs(x: f32) -> vec4<f32> {
    let cubic_alpha = -0.75f;
    let x_abs = abs(x);
    var coeffs: vec4<f32>;
    coeffs[0] = (((cubic_alpha * (x_abs + 1) - 5 * cubic_alpha) * (x_abs + 1) + 8 * cubic_alpha) * (x_abs + 1) - 4 * cubic_alpha);
    coeffs[1] = (((cubic_alpha + 2) * x_abs - (cubic_alpha + 3)) * x_abs * x_abs + 1);
    coeffs[2] = (((cubic_alpha + 2) * (1 - x_abs) - (cubic_alpha + 3)) * (1 - x_abs) * (1 - x_abs) + 1);
    coeffs[3] = (((cubic_alpha * (2 - x_abs) - 5 * cubic_alpha) * (2 - x_abs) + 8 * cubic_alpha) * (2 - x_abs) - 4 * cubic_alpha);
    return coeffs;
  }
`,cd=e=>`
  fn gs_bicubic_interpolate(p: mat4x4<${e}>, x: f32, y: f32) -> ${e} {
    var v: vec4<f32>;
    var coeffs = gs_get_cubic_coeffs(x);
    for (var i = 0; i < 4; i++) {
      v[i] = coeffs[0] * p[i][0] + coeffs[1] * p[i][1] + coeffs[2] * p[i][2] + coeffs[3] * p[i][3];
    }
    coeffs = gs_get_cubic_coeffs(y);
    let pixel = ${e}(coeffs[0] * v[0] + coeffs[1] * v[1] + coeffs[2] * v[2] + coeffs[3] * v[3]);
    return pixel;
  }
`,hd=e=>`
  fn gs_denormalize(n: f32, length: i32) -> f32 {
    ${e.alignCorners===0?`
    // alignCorners: false => [-1, 1] to [-0.5, length - 0.5]
    return ((n + 1.0) * f32(length) - 1.0) / 2.0;
    `:`
    // alignCorners: true => [-1, 1] to [0, length - 1]
    return (n + 1.0) / 2.0 * (f32(length - 1));
    `}
  }
`,fd=e=>`
  ${e.paddingMode==="reflection"?`
      fn gs_reflect(x: i32, x_min: f32, x_max: f32) -> u32 {
        var dx = 0.0;
        var fx = f32(x);
        let range = x_max - x_min;
        if (fx < x_min) {
          dx = x_min - fx;
          let n = u32(dx / range);
          let r = dx - f32(n) * range;
          if (n % 2 == 0) {
            fx = x_min + r;
          } else {
            fx = x_max - r;
          }
        } else if (fx > x_max) {
          dx = fx - x_max;
          let n = u32(dx / range);
          let r = dx - f32(n) * range;
          if (n % 2 == 0) {
            fx = x_max - r;
          } else {
            fx = x_min + r;
          }
        }
        return u32(fx);
      }`:""}
`,md=(e,t,r)=>`
  fn pixel_at_grid(r: i32, c: i32, H: i32, W: i32, batch: u32, channel: u32, border: vec4<f32>) -> ${t} {
     var pixel = ${t}(0);
     var indices = vec4<u32>(0);
     indices[${vt}] = batch;
     indices[${Et}] = channel;`+(()=>{switch(r.paddingMode){case"zeros":return`
          if (r >= 0 && r < H && c >=0 && c < W) {
            indices[${Xt}] = u32(r);
            indices[${Qt}] = u32(c);
          } else {
            return ${t}(0);
          }
        `;case"border":return`
          indices[${Xt}] = u32(clamp(r, 0, H - 1));
          indices[${Qt}] = u32(clamp(c, 0, W - 1));
        `;case"reflection":return`
          indices[${Xt}] = gs_reflect(r, border[1], border[3]);
          indices[${Qt}] = gs_reflect(c, border[0], border[2]);
        `;default:throw new Error(`padding mode ${r.paddingMode} is not supported`)}})()+`
    return ${e.getByIndices("indices")};
  }
`,gd=(e,t,r)=>(()=>{switch(r.mode){case"nearest":return`
          let result = pixel_at_grid(i32(round(y)), i32(round(x)), H_in, W_in, indices[${vt}], indices[${Et}], border);
        `;case"bilinear":return`
          let x1 = i32(floor(x));
          let y1 = i32(floor(y));
          let x2 = x1 + 1;
          let y2 = y1 + 1;

          let p11 = pixel_at_grid(y1, x1, H_in, W_in, indices[${vt}], indices[${Et}], border);
          let p12 = pixel_at_grid(y1, x2, H_in, W_in, indices[${vt}], indices[${Et}], border);
          let p21 = pixel_at_grid(y2, x1, H_in, W_in, indices[${vt}], indices[${Et}], border);
          let p22 = pixel_at_grid(y2, x2, H_in, W_in, indices[${vt}], indices[${Et}], border);

          let dx2 = ${t}(f32(x2) - x);
          let dx1 = ${t}(x - f32(x1));
          let dy2 = ${t}(f32(y2) - y);
          let dy1 = ${t}(y - f32(y1));
          let result = dy2 * (dx2 * p11 + dx1 * p12) + dy1 * (dx2 * p21 + dx1 * p22);
        `;case"bicubic":return`
          let x0 = i32(floor(x)) - 1;
          let y0 = i32(floor(y)) - 1;
          var p: mat4x4<${t}>;
          for (var h = 0; h < 4; h++) {
            for (var w = 0; w < 4; w++) {
              p[h][w] = pixel_at_grid(h + y0, w + x0, H_in, W_in, indices[${vt}], indices[${Et}], border);
            }
          }

          let dx = x - f32(x0 + 1);
          let dy = y - f32(y0 + 1);
          let result = gs_bicubic_interpolate(p, dx, dy);
        `;default:throw new Error(`mode ${r.mode} is not supported`)}})()+`${e.setByOffset("global_idx","result")}`,yd=(e,t)=>{let r=N("x",e[0].dataType,e[0].dims.length),i=[e[1].dims[0],e[1].dims[1],e[1].dims[2]],n=N("grid",e[1].dataType,i.length,2),s=[e[0].dims[0],e[0].dims[1],e[1].dims[1],e[1].dims[2]];t.format==="NHWC"&&(s=[e[0].dims[0],e[1].dims[1],e[1].dims[2],e[0].dims[3]],[vt,Et,Xt,Qt]=[0,3,1,2]);let a=Q("output",e[0].dataType,s.length),u=r.type.value,l=R.size(s),d=[{type:12,data:l},...te(e[0].dims,i,s)],h=c=>`
  ${c.registerUniform("output_size","u32").declareVariables(r,n,a)}
  ${pd}
  ${cd(u)}
  ${hd(t)}
  ${fd(t)}
  ${md(r,u,t)}

  ${c.mainStart()}
    ${c.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
      let H_in = i32(uniforms.x_shape[${Xt}]);
      let W_in = i32(uniforms.x_shape[${Qt}]);

      ${t.alignCorners===0?`
      let x_min = -0.5;
      let x_max = f32(W_in) - 0.5;
      let y_min = -0.5;
      let y_max = f32(H_in) - 0.5;
      `:`
      let x_min = 0.0;
      let x_max = f32(W_in) - 1.0;
      let y_min = 0.0;
      let y_max = f32(H_in) - 1.0;
      `};
      let border = vec4<f32>(x_min, y_min, x_max, y_max);

      let indices = ${a.offsetToIndices("global_idx")};
      var grid_indices = vec3<u32>(indices[${vt}], indices[${Xt}], indices[${Qt}]);
      let nxy = ${n.getByIndices("grid_indices")};
      var x = gs_denormalize(f32(nxy[0]), W_in);
      var y = gs_denormalize(f32(nxy[1]), H_in);

      ${gd(a,u,t)}
  }`;return{name:"GridSample",shaderCache:{hint:`${t.cacheKey}`,inputDependencies:["type","type"]},getRunData:c=>{let f=R.size(s);return{outputs:[{dims:s,dataType:c[0].dataType}],dispatchGroup:{x:Math.ceil(f/64)},programUniforms:d}},getShaderSource:h}},bf=(e,t)=>{dd(e.inputs),e.compute(yd(e.inputs,t))},_f=e=>$e({alignCorners:e.align_corners,mode:e.mode,paddingMode:e.padding_mode,format:e.format})}),vf=q(()=>{"use strict";ae(),ue(),Re(),Aa(),Ma(),le(),Gt(),He=(e,t)=>e.length>t&&e[t].dims.length>0?e[t]:void 0,bd=(e,t)=>{let r=e[0],i=He(e,1),n=He(e,2),s=He(e,3),a=He(e,4),u=He(e,5),l=He(e,6),d=He(e,7);if(r.dims.length!==3&&r.dims.length!==5)throw new Error("Input query is expected to have 3 or 5 dimensions");let h=r.dims[0],c=r.dims[1],f=r.dims.length===3?r.dims[2]:t.numHeads*r.dims[4],b=c,y=0,_=0,k=Math.floor(f/t.numHeads);if(l&&d&&R.size(l.dims)&&R.size(d.dims)){if(l.dims.length!==4)throw new Error('Input "past_key" is expected to have 4 dimensions');if(l.dims[0]!==h||l.dims[1]!==t.numHeads||l.dims[3]!==k)throw new Error('Input "past_key" shape (batch_size, num_heads, past_sequence_length, head_size)');if(d.dims[0]!==h||d.dims[1]!==t.numHeads||d.dims[3]!==k)throw new Error('Input "past_value" shape (batch_size, num_heads, past_sequence_length, head_size)');if(l.dims[2]!==d.dims[2])throw new Error('Input "past_key" and "past_value" shall have same dim 2 (past_sequence_length)');if(d.dims.length!==4)throw new Error('Input "past_value" is expected to have 4 dimensions');y=l.dims[2],_=l.dims[2]}else if(l&&R.size(l.dims)||d&&R.size(d.dims))throw new Error('Input "past_key" and "past_value" shall be both present or both absent');let $;if(i&&R.size(i.dims)>0){if(r.dims.length!==3)throw new Error('Input "query" is expected to have 3 dimensions when key is given');if(i.dims.length<3||i.dims.length>5)throw new Error('Input "key" is expected to have 3, 4, or 5 dimensions');if(r.dims[0]!==i.dims[0])throw new Error('Input "query" and "key" shall have same dim 0 (batch size)');if(i.dims.length===3){if(i.dims[2]!==r.dims[2])throw new Error('Input "query" and "key" shall have same dim 2 (hidden_size)');$=2,b=i.dims[1]}else if(i.dims.length===5){if(i.dims[2]!==t.numHeads||i.dims[3]!==2||i.dims[4]!==k)throw new Error('Expect "key" shape (batch_size, kv_sequence_length, num_heads, 2, head_size) for packed kv');if(n)throw new Error('Expect "value" be none when "key" has packed kv format.');$=5,b=i.dims[1]}else{if(i.dims[1]!==t.numHeads||i.dims[3]!==k)throw new Error('Expect "key" shape (batch_size, num_heads, kv_sequence_length, head_size) for past_key');$=0,b=i.dims[2]}}else{if(r.dims.length!==5)throw new Error('Input "query" is expected to have 5 dimensions when key is empty');if(r.dims[2]!==t.numHeads||r.dims[3]!==3)throw new Error('Expect "query" shape (batch_size, kv_sequence_length, num_heads, 3, head_size) for packed kv');$=3}if(s&&R.size(s.dims)>0){if(s.dims.length!==1)throw new Error('Input "bias" is expected to have 1 dimension');if(i&&i.dims.length===5&&i.dims[3]===2)throw new Error("bias is not allowed for packed kv.")}let w=y+b,I=0;if(a&&R.size(a.dims)>0){I=8;let A=a.dims;throw A.length===1?A[0]===h?I=1:A[0]===3*h+2&&(I=3):A.length===2&&A[0]===h&&A[1]===w&&(I=5),I===8?new Error('Input "key_padding_mask" shape shall be (batch_size) or (batch_size, total_sequence_length)'):new Error("Mask not supported")}let S=!1,T=f;if(n&&R.size(n.dims)>0){if(n.dims.length!==3&&n.dims.length!==4)throw new Error('Input "value" is expected to have 3 or 4 dimensions');if(r.dims[0]!==n.dims[0])throw new Error('Input "query" and "value" shall have same dim 0 (batch_size)');if(n.dims.length===3){if(b!==n.dims[1])throw new Error('Input "key" and "value" shall have the same dim 1 (kv_sequence_length)');T=n.dims[2]}else{if(b!==n.dims[2])throw new Error('Input "key" and "value" shall have the same dim 2 (kv_sequence_length)');T=n.dims[1]*n.dims[3],S=!0}}let C=!1;if(a&&R.size(a.dims)>0)throw new Error("Key padding mask is not supported");if(u&&R.size(u.dims)>0){if(u.dims.length!==4)throw new Error('Input "attention_bias" is expected to have 4 dimensions');if(u.dims[0]!==h||u.dims[1]!==t.numHeads||u.dims[2]!==c||u.dims[3]!==w)throw new Error('Expect "attention_bias" shape (batch_size, num_heads, sequence_length, total_sequence_length)')}return{batchSize:h,sequenceLength:c,pastSequenceLength:y,kvSequenceLength:b,totalSequenceLength:w,maxSequenceLength:_,inputHiddenSize:0,hiddenSize:f,vHiddenSize:T,headSize:k,vHeadSize:Math.floor(T/t.numHeads),numHeads:t.numHeads,isUnidirectional:!1,pastPresentShareBuffer:!1,maskFilterValue:t.maskFilterValue,maskType:I,scale:t.scale,broadcastResPosBias:C,passPastInKv:S,qkvFormat:$}},wf=e=>$e({...e}),Un=$e({perm:[0,2,1,3]}),_d=(e,t,r,i,n,s,a)=>{let u=[i,n,s],l=R.size(u),d=[{type:12,data:l},{type:12,data:a},{type:12,data:s}],h=c=>{let f=Q("qkv_with_bias",t.dataType,u),b=N("qkv",t.dataType,u),y=N("bias",r.dataType,u),_=[{name:"output_size",type:"u32"},{name:"bias_offset",type:"u32"},{name:"hidden_size",type:"u32"}];return`
  ${c.registerUniforms(_).declareVariables(b,y,f)}
  ${c.mainStart()}
    ${c.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let bias_offset_idx = (global_idx % uniforms.hidden_size) + uniforms.bias_offset;

    qkv_with_bias[global_idx] = qkv[global_idx] + bias[bias_offset_idx];
  }`};return e.compute({name:"MultiHeadAttentionAddBias",shaderCache:{inputDependencies:["type","type"]},getRunData:()=>({outputs:[{dims:u,dataType:t.dataType,gpuDataType:0}],dispatchGroup:{x:Math.ceil(l/64)},programUniforms:d}),getShaderSource:h},{inputs:[t,r],outputs:[-1]})[0]},Dr=(e,t,r,i,n,s,a,u)=>{let l=s;if(a&&R.size(a.dims)>0){if(i===1)throw new Error("AddBiasReshape is not implemented. Please export your model with packed QKV or KV");return l=_d(e,s,a,t,i,r*n,u),l=l.reshape([t,i,r,n]),r===1||i===1?l:e.compute(Xe(l,Un.perm),{inputs:[l],outputs:[-1]})[0]}else return s.dims.length===3&&(l=s.reshape([t,i,r,n])),r===1||i===1?l:e.compute(Xe(l,Un.perm),{inputs:[l],outputs:[-1]})[0]},$f=(e,t)=>{let r=bd(e.inputs,t),i=e.inputs[0],n=He(e.inputs,1),s=He(e.inputs,2),a=He(e.inputs,3),u=He(e.inputs,4),l=He(e.inputs,5),d=He(e.inputs,6),h=He(e.inputs,7);if(i.dims.length===5)throw new Error("Packed QKV is not implemented");if(n?.dims.length===5)throw new Error("Packed KV is not implemented");let c=n&&s&&n.dims.length===4&&s.dims.length===4,f=Dr(e,r.batchSize,r.numHeads,r.sequenceLength,r.headSize,i,a,0);if(c)return Lr(e,f,n,s,u,void 0,d,h,l,r);if(!n||!s)throw new Error("key and value must be provided");let b=Dr(e,r.batchSize,r.numHeads,r.kvSequenceLength,r.headSize,n,a,r.hiddenSize),y=Dr(e,r.batchSize,r.numHeads,r.kvSequenceLength,r.vHeadSize,s,a,2*r.hiddenSize);Lr(e,f,b,y,u,void 0,d,h,l,r)}}),Sf=q(()=>{"use strict";ae(),ue(),Re(),le(),wd=e=>{if(!e||e.length<1)throw new Error("too few inputs")},$d=(e,t)=>{let r=[],i=t.numOutputs;return e[1].dims[0]>0&&(e[1].getBigInt64Array().forEach(n=>r.push(Number(n))),i=r.length),$e({numOutputs:i,axis:t.axis,splitSizes:r})},vd=e=>`
fn calculateOutputIndex(index: u32) -> u32 {
    for (var i: u32 = 0u; i < ${e}u; i += 1u ) {
    if (index < ${ee("uniforms.size_in_split_axis","i",e)}) {
        return i;
    }
    }
    return ${e}u;
}`,xd=e=>{let t=e.length,r=[];for(let i=0;i<t;++i){let n=e[i].setByIndices("indices","input[global_idx]");t===1?r.push(n):i===0?r.push(`if (output_number == ${i}u) { ${n} }`):i===t-1?r.push(`else { ${n} }`):r.push(`else if (output_number == ${i}) { ${n} }`)}return`
      fn writeBufferData(output_number: u32, indices: ${e[0].type.indices}, global_idx: u32) {
        ${r.join(`
`)}
      }`},ga=(e,t)=>{let r=e[0].dims,i=R.size(r),n=e[0].dataType,s=R.normalizeAxis(t.axis,r.length),a=new Array(t.numOutputs),u=N("input",n,r.length),l=new Array(t.numOutputs),d=[],h=[],c=0,f=[{type:12,data:i}];for(let y=0;y<t.numOutputs;y++){c+=t.splitSizes[y],l[y]=c;let _=r.slice();_[s]=t.splitSizes[y],h.push(_),a[y]=Q(`output${y}`,n,_.length),d.push({dims:h[y],dataType:e[0].dataType})}f.push({type:12,data:l},...te(r,...h));let b=y=>`
  ${y.registerUniform("input_size","u32").registerUniform("size_in_split_axis","u32",l.length).declareVariables(u,...a)}
  ${vd(l.length)}
  ${xd(a)}

  ${y.mainStart()}
    ${y.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.input_size")}

    var indices = ${u.offsetToIndices("global_idx")};
    var index = ${u.indicesGet("indices",s)};
    let output_number = calculateOutputIndex(index);
    if (output_number != 0) {
      index -= ${ee("uniforms.size_in_split_axis","output_number - 1u",l.length)};
      ${u.indicesSet("indices",s,"index")};
    }
    writeBufferData(output_number, indices, global_idx);
  }`;return{name:"Split",shaderCache:{hint:t.cacheKey,inputDependencies:["rank"]},getShaderSource:b,getRunData:()=>({outputs:d,dispatchGroup:{x:Math.ceil(i/64)},programUniforms:f})}},xf=(e,t)=>{wd(e.inputs);let r=e.inputs.length===1?t:$d(e.inputs,t);e.compute(ga(e.inputs,r),{inputs:[0]})},kf=e=>{let t=e.axis,r=e.splitSizes,i=e.numOutputs<0?r.length:e.numOutputs;if(i!==r.length)throw new Error("numOutputs and splitSizes length must be equal");return $e({axis:t,numOutputs:i,splitSizes:r})}}),Tf=q(()=>{"use strict";ae(),ue(),Re(),le(),kd=(e,t)=>{let[r,i,n,s]=e,{numHeads:a,rotaryEmbeddingDim:u}=t;if(r.dims.length!==3&&r.dims.length!==4)throw new Error(`Input 'x' is expected to have 3 or 4 dimensions, got ${r.dims.length}`);if(!R.areEqual(i.dims,[])&&!R.areEqual(i.dims,[1])&&i.dims.length!==2)throw new Error(`Input 'position_ids' is expected to have 0, 1, or 2 dimensions, got ${i.dims.length}`);if(n.dims.length!==2)throw new Error(`Input 'cos_cache' is expected to have 2 dimensions, got ${n.dims.length}`);if(s.dims.length!==2)throw new Error(`Input 'sin_cache' is expected to have 2 dimensions, got ${s.dims.length}`);if(!R.areEqual(n.dims,s.dims))throw new Error("Inputs 'cos_cache' and 'sin_cache' are expected to have the same shape");if(u>0&&a===0)throw new Error("num_heads must be provided if rotary_embedding_dim is specified");let l=r.dims[0],d=r.dims[r.dims.length-2],h=n.dims[0],c=R.sizeFromDimension(r.dims,1)/d,f=u===0?n.dims[1]*2:c/a;if(u>f)throw new Error("rotary_embedding_dim must be less than or equal to head_size");if(i.dims.length===2){if(l!==i.dims[0])throw new Error(`Input 'position_ids' dimension 0 should be of size batch_size, got ${i.dims[0]}`);if(d!==i.dims[1])throw new Error(`Input 'position_ids' dimension 1 should be of size sequence_length, got ${i.dims[1]}`)}if(d>h)throw new Error("Updating cos_cache and sin_cache in RotaryEmbedding is not currently supported");if(f/2!==n.dims[1]&&u/2!==n.dims[1])throw new Error(`Input 'cos_cache' dimension 1 should be same as head_size / 2 or rotary_embedding_dim / 2, got ${n.dims[1]}`)},Ii=(e,t)=>{let{interleaved:r,numHeads:i,rotaryEmbeddingDim:n,scale:s}=t,a=e[0].dims[0],u=R.sizeFromDimension(e[0].dims,1),l=e[0].dims[e[0].dims.length-2],d=u/l,h=e[2].dims[1],c=n===0?h*2:d/i,f=new Array(a,l,d/c,c-h),b=R.computeStrides(f),y=[{type:1,data:s},{type:12,data:f},{type:12,data:b},...e[0].dims.length===3?new Array({type:12,data:[u,d,c,1]}):[],...e[0].dims.length===4?new Array({type:12,data:[u,c,l*c,1]}):[],...te(e[0].dims,e[1].dims,e[2].dims,e[3].dims,e[0].dims)],_=k=>{let $=N("input",e[0].dataType,e[0].dims.length),w=N("position_ids",e[1].dataType,e[1].dims.length),I=N("cos_cache",e[2].dataType,e[2].dims.length),S=N("sin_cache",e[3].dataType,e[3].dims.length),T=Q("output",e[0].dataType,e[0].dims.length);return k.registerUniforms([{name:"scale",type:"f32"},{name:"global_shape",type:"u32",length:f.length},{name:"global_strides",type:"u32",length:b.length},{name:"input_output_strides",type:"u32",length:b.length}]),`
        ${k.declareVariables($,w,I,S,T)}

        ${k.mainStart(yr)}
          let half_rotary_emb_dim = uniforms.${I.name}_shape[1];
          let bsnh = global_idx / uniforms.global_strides % uniforms.global_shape;
          let size = uniforms.global_shape[0] * uniforms.global_strides[0];
          ${k.guardAgainstOutOfBoundsWorkgroupSizes("size")}

          if (bsnh[3] < half_rotary_emb_dim) {
            let position_ids_idx =
                ${w.broadcastedIndicesToOffset("bsnh.xy",Q("",w.type.tensor,2))};
            let position_id =
                u32(${w.getByOffset("position_ids_idx")}) + select(0, bsnh[1], position_ids_idx == 0);
            let i = dot(bsnh, uniforms.input_output_strides) + select(0, bsnh[3], ${r});
            let j = i + select(half_rotary_emb_dim, 1, ${r});
            let re = ${$.getByOffset("i")} * ${I.get("position_id","bsnh[3]")} -
                ${$.getByOffset("j")} * ${S.get("position_id","bsnh[3]")};
            ${T.setByOffset("i","re")}
            let im = ${$.getByOffset("i")} * ${S.get("position_id","bsnh[3]")} +
                ${$.getByOffset("j")} * ${I.get("position_id","bsnh[3]")};
            ${T.setByOffset("j","im")}
          } else {
            let k = dot(bsnh, uniforms.input_output_strides) + half_rotary_emb_dim;
            ${T.setByOffset("k",$.getByOffset("k"))}
          }
        }`};return{name:"RotaryEmbedding",shaderCache:{hint:$e({interleaved:r}).cacheKey,inputDependencies:["rank","rank","rank","rank"]},getShaderSource:_,getRunData:()=>({outputs:[{dims:e[0].dims,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(R.size(f)/yr)},programUniforms:y})}},If=(e,t)=>{kd(e.inputs,t),e.compute(Ii(e.inputs,t))}}),bb=q(()=>{"use strict";Re(),ae(),Ma(),vf(),Sf(),Gt(),Tf(),le(),Sd=(e,t)=>{if(t.doRotary&&e.length<=7)throw new Error("cos_cache and sin_cache inputs are required if do_rotary is specified");let r=e[0],i=e[1],n=e[2],s=e[3],a=e[4];if(t.doRotary!==0&&e.length<=7)throw new Error("cos_cast and sin_cache are expected if do_rotary attribute is non-zero");if(t.localWindowSize!==-1)throw new Error("Local attention is not supported");if(t.softcap!==0)throw new Error("Softcap is not supported");if(t.rotaryInterleaved!==0)throw new Error("Rotary interleaved is not supported");if(t.smoothSoftmax)throw new Error("Smooth softmax is not supported");if(r.dims.length!==3&&r.dims.length!==5)throw new Error("Input query is expected to have 3 or 5 dimensions");let u=!1,l=r.dims[0],d=r.dims[1],h=r.dims.length===3?u?r.dims[2]/3:r.dims[2]:t.numHeads*r.dims[4],c=d,f=0,b=!i||i.dims.length===0,y=Math.floor(b?h/(t.numHeads+2*t.kvNumHeads):h/t.numHeads);b&&(h=y*t.numHeads);let _=s&&s.dims.length!==0,k=a&&a.dims.length!==0;if(_&&s.dims.length===4&&s.dims[0]===l&&s.dims[1]!==t.kvNumHeads&&s.dims[2]===t.kvNumHeads&&s.dims[3]===y)throw new Error("BSNH pastKey/pastValue is not supported");if(_&&k){if(s.dims.length!==4)throw new Error('Input "past_key" is expected to have 4 dimensions');if(a.dims.length!==4)throw new Error('Input "past_value" is expected to have 4 dimensions');f=s.dims[2]}else if(_||k)throw new Error('Input "past_key" and "past_value" shall be both present or both absent');let $=1;if(i&&i.dims.length>0){if(r.dims.length!==3)throw new Error('Input "query" is expected to have 3 dimensions when key is given');if(i.dims.length<3||i.dims.length>5)throw new Error('Input "key" is expected to have 3, 4, or 5 dimensions');if(r.dims[0]!==i.dims[0])throw new Error('Input "query" and "key" shall have same dim 0 (batch size)');if(i.dims.length===3){if(r.dims[2]%i.dims[2]!==0)throw new Error('Dimension 2 of "query" should be a multiple of "key"');c=i.dims[1]}else if(i.dims.length===5){if(i.dims[2]!==t.numHeads||i.dims[3]!==2||i.dims[4]!==y)throw new Error('Expect "key" shape (batch_size, kv_sequence_length, num_heads, 2, head_size) for packed kv');if(n)throw new Error('Expect "value" be none when "key" has packed kv format.');c=i.dims[1]}else{if(i.dims[1]!==t.numHeads||i.dims[3]!==y)throw new Error('Expect "key" shape (batch_size, num_heads, kv_sequence_length, head_size) for past_key');c=i.dims[2]}}else{if(r.dims.length!==3&&r.dims.length!==5)throw new Error('Input "query" is expected to have 3 or 5 dimensions when key is empty');if(r.dims.length===5&&(r.dims[2]!==t.numHeads||r.dims[3]!==3))throw new Error('Expect "query" shape (batch_size, kv_sequence_length, num_heads, 3, head_size) for packed kv');$=3}let w=0,I=!1,S=t.kvNumHeads?y*t.kvNumHeads:h;if(n&&n.dims.length>0){if(n.dims.length!==3&&n.dims.length!==4)throw new Error('Input "value" is expected to have 3 or 4 dimensions');if(r.dims[0]!==n.dims[0])throw new Error('Input "query" and "value" shall have same dim 0 (batch_size)');if(n.dims.length===3){if(c!==n.dims[1])throw new Error('Input "key" and "value" shall have the same dim 1 (kv_sequence_length)');S=n.dims[2]}else{if(c!==n.dims[2])throw new Error('Input "past_key" and "past_value" shall have the same dim 2 (kv_sequence_length)');S=n.dims[1]*n.dims[3],I=!0}}let T=e.length>4?e[5]:void 0;if(T){if(T.dims.length===0)throw new Error("seqlens_k must be at least 1D, got scalar.");let C=T.dims.reduce((A,x)=>A*x,1);if(C!==l)throw new Error(`seqlens_k must have batch_size (${l}) elements, got ${C}.`);for(let A=0;A<T.dims.length;A++)if(T.dims[A]!==1&&T.dims[A]!==l)throw new Error(`seqlens_k has unexpected shape. Each dimension must be 1 or batch_size (${l}), got dims[${A}] = ${T.dims[A]}.`)}return{batchSize:l,sequenceLength:d,pastSequenceLength:f,kvSequenceLength:c,totalSequenceLength:-1,maxSequenceLength:-1,inputHiddenSize:0,hiddenSize:h,vHiddenSize:S,headSize:y,vHeadSize:Math.floor(S/t.kvNumHeads),numHeads:t.numHeads,kvNumHeads:t.kvNumHeads,nReps:t.numHeads/t.kvNumHeads,pastPresentShareBuffer:!1,maskType:w,scale:t.scale,broadcastResPosBias:!1,passPastInKv:I,qkvFormat:$}},Id=$e({perm:[0,2,1,3]}),qn=(e,t,r)=>{let i=t,n=r.kvNumHeads;return t.dims.length===3&&r.kvSequenceLength!==0&&(i=t.reshape([r.batchSize,r.kvSequenceLength,n,r.headSize]),i=e.compute(Xe(i,Id.perm),{inputs:[i],outputs:[-1]})[0]),i},Td=(e,t,r,i)=>{let n=7,s=["type","type"],a=[e*t],u=e*t,l=[{type:12,data:u},{type:12,data:t},{type:12,data:e}],d=h=>{let c=N("seq_lens",r.dataType,r.dims),f=N("total_seq_lens",i.dataType,i.dims),b=Q("pos_ids",n,a),y=[{name:"output_size",type:"u32"},{name:"sequence_length",type:"u32"},{name:"batch_size",type:"u32"}];return`
  ${h.registerUniforms(y).declareVariables(c,f,b)}
  ${h.mainStart()}
    ${h.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
    let total_sequence_length = u32(${f.getByOffset("0")});
    let is_subsequent_prompt = uniforms.sequence_length > 1 && uniforms.sequence_length != total_sequence_length;
    let is_first_prompt = !is_subsequent_prompt && uniforms.sequence_length == total_sequence_length;
    let batch_idx = global_idx / uniforms.sequence_length;
    let sequence_idx = i32(global_idx % uniforms.sequence_length);
    var pos_id: i32 = 0;
    let seqlen = ${c.getByOffset("batch_idx")};
    let total_seqlen = seqlen + 1;
    if (is_first_prompt) {
      if (sequence_idx < total_seqlen) {
        pos_id = sequence_idx;
      } else {
        pos_id = 1;
      }
      ${b.setByOffset("global_idx","pos_id")}
    } else if (is_subsequent_prompt) {
      let past_seqlen = total_seqlen - i32(uniforms.sequence_length);
      if (past_seqlen + sequence_idx < total_seqlen) {
        pos_id = past_seqlen + sequence_idx;
      } else {
        pos_id = 1;
      }
      ${b.setByOffset("global_idx","pos_id")}
    } else if (global_idx < uniforms.batch_size) {
      ${b.setByOffset("global_idx","seqlen")}
    };
  }
  `};return{name:"GeneratePositionIds",shaderCache:{hint:`${e};${t}`,inputDependencies:s},getRunData:()=>({outputs:[{dims:a,dataType:n}],dispatchGroup:{x:Math.ceil(u/64)},programUniforms:l}),getShaderSource:d}},Ef=(e,t)=>{if(e.inputs.length>14&&e.inputs[14]||e.inputs.length>15&&e.inputs[15])throw new Error("GroupQueryAttention (JSEP): q_norm_weight / k_norm_weight inputs are not supported. The per-head Q/K RMS normalization prologue is implemented only on the CUDA and native WebGPU EPs.");let r=Sd(e.inputs,t);if(e.inputs[0].dims.length===5)throw new Error("Packed QKV is not implemented");if(e.inputs[1]?.dims.length===5)throw new Error("Packed KV is not implemented");let i=e.inputs[0],n=e.inputs[1]&&e.inputs[1].dims.length>0?e.inputs[1]:void 0,s=e.inputs[2]&&e.inputs[2].dims.length>0?e.inputs[2]:void 0,a=e.inputs[3]&&e.inputs[3].dims.length!==0?e.inputs[3]:void 0,u=e.inputs[4]&&e.inputs[4].dims.length!==0?e.inputs[4]:void 0,l=e.inputs.length>4?e.inputs[5]:void 0,d=e.inputs.length>5?e.inputs[6]:void 0,h=r.kvNumHeads?r.kvNumHeads:r.numHeads,c=$e({axis:2,numOutputs:3,splitSizes:[r.numHeads*r.headSize,h*r.headSize,h*r.headSize]}),[f,b,y]=!n&&!s?e.compute(ga([i],c),{inputs:[i],outputs:[-1,-1,-1]}):[i,n,s],_,k;if(t.doRotary){let S=e.compute(Td(r.batchSize,r.sequenceLength,l,d),{inputs:[l,d],outputs:[-1]})[0],T=e.inputs[7],C=e.inputs[8],A=$e({interleaved:t.rotaryInterleaved!==0,numHeads:r.numHeads,rotaryEmbeddingDim:0,scale:t.scale}),x=[f,S,T,C],P=[-1];_=e.compute(Ii(x,A),{inputs:x,outputs:P})[0],x.splice(0,1,b);let V=$e({interleaved:t.rotaryInterleaved!==0,numHeads:r.kvNumHeads,rotaryEmbeddingDim:0,scale:t.scale});k=e.compute(Ii(x,V),{inputs:x,outputs:P})[0]}let $=Dr(e,r.batchSize,r.numHeads,r.sequenceLength,r.headSize,t.doRotary?_:f,void 0,0),w=qn(e,t.doRotary?k:b,r),I=qn(e,y,r);Lr(e,$,w,I,void 0,void 0,a,u,void 0,r,l,d)}}),_b=q(()=>{"use strict";ae(),ue(),Gt(),le(),Ln=(e,t,r,i,n,s,a,u)=>{let l=Me(s),d=l===1?"f32":`vec${l}f`,h=l===1?"vec2f":`mat2x${l}f`,c=n*a,f=64;c===1&&(f=256);let b=[n,a,s/l],y=[n,a,2],_=["rank","type","type"],k=[];k.push(...te(b,y));let $=w=>{let I=N("x",t.dataType,3,l),S=N("scale",r.dataType,r.dims),T=N("bias",i.dataType,i.dims),C=Q("output",1,3,2),A=[I,S,T,C];return`
  var<workgroup> workgroup_shared : array<${h}, ${f}>;
  const workgroup_size = ${f}u;
  ${w.declareVariables(...A)}
  ${w.mainStart(f)}
    let batch = workgroup_index / uniforms.x_shape[1];
    let channel = workgroup_index % uniforms.x_shape[1];
    let hight = uniforms.x_shape[2];
    // initialize workgroup memory
    var sum = ${d}(0);
    var squared_sum = ${d}(0);
    for (var h = local_idx; h < hight; h += workgroup_size) {
      let value = ${d}(${I.get("batch","channel","h")});
      sum += value;
      squared_sum += value * value;
    }
    workgroup_shared[local_idx] = ${h}(sum, squared_sum);
    workgroupBarrier();

    for (var currSize = workgroup_size >> 1;  currSize > 0; currSize = currSize >> 1) {
      if (local_idx < currSize) {
        workgroup_shared[local_idx] = workgroup_shared[local_idx] + workgroup_shared[local_idx + currSize];
      }
      workgroupBarrier();
    }
    if (local_idx == 0) {
      let sum_final = ${Vt("workgroup_shared[0][0]",l)} / f32(hight * ${l});
      let squared_sum_final = ${Vt("workgroup_shared[0][1]",l)} / f32(hight * ${l});

      let inv_std_dev = inverseSqrt(squared_sum_final - sum_final * sum_final + f32(${u}));
      let channel_scale = inv_std_dev * f32(scale[channel]);
      let channel_shift = f32(bias[channel]) - sum_final * channel_scale;
      output[workgroup_index] = vec2f(channel_scale, channel_shift);
    }
  }`};return e.compute({name:"InstanceNormComputeChannelScaleShift",shaderCache:{hint:`${l};${u};${f}`,inputDependencies:_},getRunData:()=>({outputs:[{dims:y,dataType:1}],dispatchGroup:{x:c},programUniforms:k}),getShaderSource:$},{inputs:[t,r,i],outputs:[-1]})[0]},Ed=(e,t,r)=>{let i=t[0].dims,n=i,s=2,a=i[0],u=i[1],l=R.sizeFromDimension(i,s),d=Me(l),h=R.size(n)/d,c=Ln(e,t[0],t[1],t[2],a,l,u,r.epsilon),f=[a,u,l/d],b=[a,u],y=["type","none"],_=k=>{let $=N("x",t[0].dataType,f.length,d),w=N("scale_shift",1,b.length,2),I=Q("output",t[0].dataType,f.length,d),S=[$,w,I];return`
  ${k.registerUniform("output_size","u32").declareVariables(...S)}
  ${k.mainStart()}
  ${k.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
      let outputIndices = ${I.offsetToIndices("global_idx")};
      let batch = outputIndices[0];
      let channel = outputIndices[1];
      let scale_shift = ${w.getByIndices("vec2<u32>(batch, channel)")};
      let value = ${$.getByOffset("global_idx")} * ${I.type.value}(scale_shift.x) + ${I.type.value}(scale_shift.y);
      ${I.setByOffset("global_idx","value")};
  }`};e.compute({name:"InstanceNormalization",shaderCache:{hint:`${d}`,inputDependencies:y},getRunData:()=>({outputs:[{dims:n,dataType:t[0].dataType}],dispatchGroup:{x:Math.ceil(h/64)},programUniforms:[{type:12,data:h},...te(f,b,f)]}),getShaderSource:_},{inputs:[t[0],c]})},zd=(e,t,r)=>{let i=t[0].dims,n=i,s=i[0],a=i[i.length-1],u=R.sizeFromDimension(i,1)/a,l=Me(a),d=R.size(n)/l,h=[{type:12,data:u},{type:12,data:Math.floor(a/l)}],c=["type","type"],f=!1,b=[0,i.length-1];for(let $=0;$<i.length-2;$++)f=f||i[$+1]!==1,b.push($+1);f=f&&i[i.length-1]!==1;let y=f?e.compute(Xe(e.inputs[0],b),{inputs:[e.inputs[0]],outputs:[-1]})[0]:e.inputs[0].reshape(Array.from({length:i.length},($,w)=>i[b[w]])),_=Ln(e,y,t[1],t[2],s,u,a,r.epsilon),k=$=>{let w=We(t[0].dataType),I=l===1?"vec2f":`mat${l}x2f`,S=A=>{let x=A===0?"x":"y",P=l===1?"f32":`vec${l}f`;switch(l){case 1:return`${w}(${P}(scale.${x}))`;case 2:return`vec2<${w}>(${P}(scale[0].${x}, scale[1].${x}))`;case 4:return`vec4<${w}>(${P}(scale[0].${x}, scale[1].${x}, scale[2].${x}, scale[3].${x}))`;default:throw new Error(`Not supported compoents ${l}`)}},T=N("input",t[0].dataType,t[0].dims,l),C=Q("output",t[0].dataType,n,l);return`
  @group(0) @binding(0) var<storage, read> input : array<${T.type.storage}>;
  @group(0) @binding(1) var<storage, read> scale_input : array<${I}>;
  @group(0) @binding(2) var<storage, read_write> output : array<${C.type.storage}>;
  struct Uniforms {H: u32, C : u32};
  @group(0) @binding(3) var<uniform> uniforms: Uniforms;

  ${$.mainStart()}
    let current_image_number = global_idx / (uniforms.C * uniforms.H);
    let current_channel_number = global_idx % uniforms.C;

    let scale_offset = current_image_number * uniforms.C + current_channel_number;
    let scale = scale_input[scale_offset];
    output[global_idx] = fma(input[global_idx], ${S(0)}, ${S(1)});
  }`};e.compute({name:"InstanceNormalizationNHWC",shaderCache:{hint:`${l}`,inputDependencies:c},getRunData:()=>({outputs:[{dims:n,dataType:t[0].dataType}],dispatchGroup:{x:Math.ceil(d/64)},programUniforms:h}),getShaderSource:k},{inputs:[t[0],_]})},zf=(e,t)=>{t.format==="NHWC"?zd(e,e.inputs,t):Ed(e,e.inputs,t)}}),wb=q(()=>{"use strict";ae(),ue(),le(),Cd=e=>{if(!e||e.length<2)throw new Error("layerNorm requires at least 2 inputs.")},Ad=(e,t,r)=>{let i=t.simplified,n=e[0].dims,s=e[1],a=!i&&e[2],u=n,l=R.normalizeAxis(t.axis,n.length),d=R.sizeToDimension(n,l),h=R.sizeFromDimension(n,l),c=R.size(s.dims),f=a?R.size(a.dims):0;if(c!==h||a&&f!==h)throw new Error(`Size of X.shape()[axis:] == ${h}.
       Size of scale and bias (if provided) must match this.
       Got scale size of ${c} and bias size of ${f}`);let b=[];for(let T=0;T<n.length;++T)T<l?b.push(n[T]):b.push(1);let y=Me(h),_=["type","type"],k=[{type:12,data:d},{type:1,data:h},{type:12,data:Math.floor(h/y)},{type:1,data:t.epsilon}];a&&_.push("type");let $=r>1,w=r>2,I=T=>{let C=We(e[0].dataType),A=[N("x",e[0].dataType,e[0].dims,y),N("scale",s.dataType,s.dims,y)];a&&A.push(N("bias",a.dataType,a.dims,y)),A.push(Q("output",e[0].dataType,u,y)),$&&A.push(Q("mean_data_output",1,b)),w&&A.push(Q("inv_std_output",1,b));let x=[{name:"norm_count",type:"u32"},{name:"norm_size",type:"f32"},{name:"norm_size_vectorized",type:"u32"},{name:"epsilon",type:"f32"}];return`
  ${T.registerUniforms(x).declareVariables(...A)}
  ${T.mainStart()}
    ${T.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.norm_count")}
    let offset = global_idx * uniforms.norm_size_vectorized;
    var mean_vector = ${oa("f32",y)};
    var mean_square_vector = ${oa("f32",y)};

    for (var h: u32 = 0u; h < uniforms.norm_size_vectorized; h++) {
      let value = ${mr(C,y,"x[h + offset]")};
      mean_vector += value;
      mean_square_vector += value * value;
    }
    let mean = ${Vt("mean_vector",y)} / uniforms.norm_size;
    let inv_std_dev = inverseSqrt(${Vt("mean_square_vector",y)} / uniforms.norm_size ${i?"":"- mean * mean"} + uniforms.epsilon);

    for (var j: u32 = 0; j < uniforms.norm_size_vectorized; j++) {
      let f32input = ${mr(C,y,"x[j + offset]")};
      let f32scale = ${mr(C,y,"scale[j]")};
      output[j + offset] = ${A[0].type.value}((f32input ${i?"":"- mean"}) * inv_std_dev * f32scale
        ${a?`+ ${mr(C,y,"bias[j]")}`:""}
      );
    }

    ${$?"mean_data_output[global_idx] = mean":""};
    ${w?"inv_std_output[global_idx] = inv_std_dev":""};
  }`},S=[{dims:u,dataType:e[0].dataType}];return $&&S.push({dims:b,dataType:1}),w&&S.push({dims:b,dataType:1}),{name:"LayerNormalization",shaderCache:{hint:`${y};${r};${i}`,inputDependencies:_},getRunData:()=>({outputs:S,dispatchGroup:{x:Math.ceil(d/64)},programUniforms:k}),getShaderSource:I}},Cf=(e,t)=>{Cd(e.inputs),e.compute(Ad(e.inputs,t,e.outputCount))}}),$b=q(()=>{"use strict";ue(),Ua(),qa(),Od=e=>{if(!e||e.length!==2)throw new Error("MatMul requires 2 inputs.");if(e[0].dims[e[0].dims.length-1]!==e[1].dims[e[1].dims.length-2])throw new Error("shared dimension does not match.")},Af=e=>{Od(e.inputs);let t=gr.calcShape(e.inputs[0].dims,e.inputs[1].dims,!0);if(!t)throw new Error("Can't use matmul on the given tensors");let r=t[t.length-1],i=e.inputs[0].dims[e.inputs[0].dims.length-1];if(r<8&&i<8)e.compute(Pa(e.inputs,{activation:""},t));else{let n=t[t.length-2],s=R.size(e.inputs[0].dims.slice(0,-2)),a=R.size(e.inputs[1].dims.slice(0,-2));if(s!==1&&n===1&&a===1){let u=e.inputs[0].reshape([1,s,i]),l=e.inputs[1].reshape([1,i,r]),d=[1,s,r],h=[u,l];e.compute(Si(h,{activation:""},t,d),{inputs:h})}else e.compute(Si(e.inputs,{activation:""},t))}}}),vb=q(()=>{"use strict";ae(),ue(),Re(),le(),Bd=(e,t)=>{if(e.length<3||e.length>4)throw new Error("MatMulNBits requires 3 or 4 inputs");let r=e[0],i=r.dims.length;if(r.dims[i-1]!==t.k)throw new Error("The last dim of input shape does not match the k value");let n=Math.floor((t.k+t.blockSize-1)/t.blockSize),s=t.blockSize/8*t.bits,a=e[1];if(!R.areEqual(a.dims,[t.n,n,s]))throw new Error("The second inputs must be 3D tensor with shape N X nBlocksPerCol X blobSize");let u=e[2].dims;if(R.size(u)!==t.n*n)throw new Error("scales input size error.");if(e.length===4){let l=e[3].dims,d=t.n*(t.bits===8?n:Math.floor((n*t.bits+7)/8));if(R.size(l)!==d)throw new Error("zeroPoints input size error.")}},Md=(e,t)=>{let r=e[0].dims,i=r.length,n=r[i-2],s=t.k,a=t.n,u=r.slice(0,i-2),l=R.size(u),d=e[1].dims[2]/4,h=e[0].dataType,c=Me(t.k),f=Me(d),b=Me(a),y=u.concat([n,a]),_=n>1&&a/b%2===0?2:1,k=R.size(y)/b/_,$=64,w=[],I=[l,n,s/c],S=R.convertShape(e[1].dims).slice();S.splice(-1,1,d/f),w.push(...te(I)),w.push(...te(S)),w.push(...te(e[2].dims)),e.length===4&&w.push(...te(R.convertShape(e[3].dims)));let T=[l,n,a/b];w.push(...te(T));let C=A=>{let x=I.length,P=N("a",e[0].dataType,x,c),V=N("b",12,S.length,f),K=N("scales",e[2].dataType,e[2].dims.length),H=[P,V,K],j=e.length===4?N("zero_points",12,e[3].dims.length):void 0;j&&H.push(j);let de=T.length,O=Q("output",e[0].dataType,de,b),L=We(e[0].dataType),ne=(()=>{switch(c){case 1:return`array<${L}, 8>`;case 2:return`mat4x2<${L}>`;case 4:return`mat2x4<${L}>`;default:throw new Error(`${c}-component is not supported.`)}})(),re=Math.floor(32/t.bits),X=Math.floor(re/8),pe=()=>{let J="";for(let Y=0;Y<X;Y++){let xe=Y*t.bits*4,Pe=xe+t.bits;J+=`
          // reuse a data (pass ${Y})
            var input_offset${Y>0?Y:""} = ${Y===0?P.indicesToOffset(`${P.type.indices}(batch, row, word_offset)`):"input_offset"};
            var a_data${Y>0?Y:""}: ${ne};
            for (var j${Y>0?Y:""}: u32 = 0; j${Y>0?Y:""} < ${8/c}; j${Y>0?Y:""}++) {
              a_data${Y>0?Y:""}[j${Y>0?Y:""}] = ${P.getByOffset(`input_offset${Y>0?Y:""}`)};
              input_offset${Y>0?Y:""}++;
            }
          `;for(let Be=0;Be<b*_;Be++)J+=`
            b_value = ${f===1?`b${Be}_data`:`b${Be}_data[i]`};
            ${t.bits===2?`{
              let half_word = b_value >> ${Y*16}u;
              let byte_lo = half_word & 0xFFu;
              let byte_hi = (half_word >> 8u) & 0xFFu;
              let spread_word = (byte_lo & 0xFu) | ((byte_lo >> 4u) << 8u) | ((byte_hi & 0xFu) << 16u) | ((byte_hi >> 4u) << 24u);
              b_value_lower = unpack4xU8(spread_word & b_mask);
              b_value_upper = unpack4xU8((spread_word >> 2u) & b_mask);
            }`:`b_value_lower = unpack4xU8((b_value >> ${xe}u) & b_mask);
            b_value_upper = unpack4xU8((b_value >> ${Pe}u) & b_mask);`}
            b_quantized_values = ${ne}(${Array.from({length:4},(Ue,ge)=>`${L}(b_value_lower[${ge}]), ${L}(b_value_upper[${ge}])`).join(", ")});
            b_dequantized_values = ${c===1?`${ne}(${Array.from({length:8},(Ue,ge)=>`(b_quantized_values[${ge}] - ${j?`zero_point${Be}`:"zero_point"}) * scale${Be}`).join(", ")});`:`(b_quantized_values - ${ne}(${Array(8).fill(`${j?`zero_point${Be}`:"zero_point"}`).join(",")})) * scale${Be};`};
            workgroup_shared[local_id.x * ${_} + ${Math.floor(Be/b)}]${b>1?`[${Be%b}]`:""} += ${Array.from({length:8/c},(Ue,ge)=>`${c===1?`a_data${Y>0?Y:""}[${ge}] * b_dequantized_values[${ge}]`:`dot(a_data${Y>0?Y:""}[${ge}], b_dequantized_values[${ge}])`}`).join(" + ")};
          `}return J},U=()=>{let J=`
            var col_index = col * ${b};
            ${j?`
            let zero_point_values_per_byte: u32 = ${Math.floor(8/t.bits)}u;
            let zero_point_bytes_per_col = (nBlocksPerCol + zero_point_values_per_byte - 1u) / zero_point_values_per_byte;
            var zero_point_byte_count: u32;
            var zero_point_word_index: u32;
            var zero_point_byte_offset: u32;
            let zero_point_sub_offset: u32 = block % zero_point_values_per_byte;
            var zero_point_bits_offset: u32;
            var zero_point_word: u32;`:`
            // The default zero point is ${Math.pow(2,t.bits-1)} for unsigned ${t.bits}-bit quantization.
            let zero_point = ${L}(${Math.pow(2,t.bits-1).toFixed(1)});`}
            `;for(let Y=0;Y<b*_;Y++)J+=`
            let scale${Y} = ${K.getByOffset("col_index * nBlocksPerCol + block")};
            ${j?`
            zero_point_byte_count = col_index * zero_point_bytes_per_col + (block / zero_point_values_per_byte);
            zero_point_word_index = zero_point_byte_count >> 0x2u;
            zero_point_byte_offset = zero_point_byte_count & 0x3u;
            zero_point_bits_offset = (zero_point_byte_offset << 3) + (zero_point_sub_offset * ${t.bits}u);
            zero_point_word = ${j.getByOffset("zero_point_word_index")} >> zero_point_bits_offset;
            let zero_point${Y} = ${L}((zero_point_word) & ${t.bits===2?"0x3u":"0xFu"});`:""}
            col_index += 1;`;return J},ie=()=>{let J=`col_index = col * ${b};`;for(let Y=0;Y<b*_;Y++)J+=`
            let b${Y}_data = ${V.getByIndices(`${V.type.indices}(col_index, block, word)`)};
            col_index += 1;`;return J+=`
            var b_value: u32;
            let b_mask: u32 = ${t.bits===2?"0x03030303u":"0x0F0F0F0Fu"};
            var b_value_lower: vec4<u32>;
            var b_value_upper: vec4<u32>;
            var b_quantized_values: ${ne};
            var b_dequantized_values: ${ne};`,J};return`
        var<workgroup> workgroup_shared: array<${O.type.value}, ${_*$}>;
        ${A.declareVariables(...H,O)}
        ${A.mainStart([$,1,1])}
          let output_indices = ${O.offsetToIndices(`(global_idx / ${$}) * ${_}`)};
          let col = output_indices[2];
          let row = output_indices[1];
          let batch = output_indices[0];
          let nBlocksPerCol = uniforms.b_shape[1];

          for (var block = local_id.x; block < nBlocksPerCol; block += ${$}) {
            //process one block
            var word_offset: u32 = block * ${t.blockSize/c};
            ${U()}
            for (var word: u32 = 0; word < ${d}; word += ${f}) {
              ${ie()}
              for (var i: u32 = 0; i < ${f}; i++) {
                ${pe()}
                word_offset += ${re/c};
              }
            }
          }
          workgroupBarrier();

          if (local_id.x < ${_}) {
            var output_value: ${O.type.value} = ${O.type.value}(0);
            var workgroup_shared_offset: u32 = local_id.x;
            for (var b: u32 = 0u; b < ${$}u; b++) {
              output_value += workgroup_shared[workgroup_shared_offset];
              workgroup_shared_offset += ${_};
            }
            ${O.setByIndices(`${O.type.indices}(batch, row, col + local_id.x)`,"output_value")};
          }
        }`};return{name:"MatMulNBits",shaderCache:{hint:`${t.blockSize};${t.bits};${c};${f};${b};${_};${$}`,inputDependencies:Array(e.length).fill("rank")},getRunData:()=>({outputs:[{dims:y,dataType:h}],dispatchGroup:{x:k},programUniforms:w}),getShaderSource:C}},Rd=(e,t)=>{let r=e[0].dims,i=r.length,n=r[i-2],s=t.k,a=t.n,u=r.slice(0,i-2),l=R.size(u),d=e[1].dims[2]/4,h=e[0].dataType,c=Me(t.k),f=Me(d),b=u.concat([n,a]),y=128,_=a%8===0?8:a%4===0?4:1,k=y/_,$=Math.floor(32/t.bits),w=k*f*$,I=w/c,S=w/t.blockSize,T=R.size(b)/_,C=[],A=[l,n,s/c],x=R.convertShape(e[1].dims).slice();x.splice(-1,1,d/f),C.push(...te(A)),C.push(...te(x)),C.push(...te(e[2].dims)),e.length===4&&C.push(...te(R.convertShape(e[3].dims)));let P=[l,n,a];C.push(...te(P));let V=K=>{let H=A.length,j=N("a",e[0].dataType,H,c),de=N("b",12,x.length,f),O=N("scales",e[2].dataType,e[2].dims.length),L=[j,de,O],ne=e.length===4?N("zero_points",12,e[3].dims.length):void 0;ne&&L.push(ne);let re=P.length,X=Q("output",e[0].dataType,re),pe=We(e[0].dataType),U=()=>{switch(c){case 1:return`
          let a_data0 = vec4<${pe}>(sub_a[word_offset], sub_a[word_offset + 1], sub_a[word_offset + 2], sub_a[word_offset + 3]);
          let a_data1 = vec4<${pe}>(sub_a[word_offset + 4], sub_a[word_offset + 5], sub_a[word_offset + 6], sub_a[word_offset + 7]);`;case 2:return`
          let a_data0 = vec4<${pe}>(sub_a[word_offset], sub_a[word_offset + 1]);
          let a_data1 = vec4<${pe}>(sub_a[word_offset + 2], sub_a[word_offset + 3]);`;case 4:return`
          let a_data0 = sub_a[word_offset];
          let a_data1 = sub_a[word_offset + 1];`;default:throw new Error(`${c}-component is not supported.`)}};return`
        var<workgroup> sub_a: array<${j.type.value}, ${I}>;
        var<workgroup> inter_results: array<array<${X.type.value}, ${k}>, ${_}>;
        ${K.declareVariables(...L,X)}
        ${K.mainStart([k,_,1])}
          let output_indices = ${X.offsetToIndices(`workgroup_index * ${_}`)};
          let col = output_indices[2];
          let row = output_indices[1];
          let batch = output_indices[0];
          let n_blocks_per_col = uniforms.b_shape[1];
          let num_tiles =  (n_blocks_per_col - 1) / ${S} + 1;

          // Loop over shared dimension.
          for (var tile: u32 = 0; tile < num_tiles; tile += 1) {
            let a_col_start = tile * ${I};
            // load one tile A data into shared memory.
            for (var a_offset = local_idx; a_offset < ${I}; a_offset += ${y})
            {
              let a_col = a_col_start + a_offset;
              if (a_col < uniforms.a_shape[2])
              {
                sub_a[a_offset] = ${j.getByIndices(`${j.type.indices}(batch, row, a_col)`)};
              } else {
                sub_a[a_offset] = ${j.type.value}(0);
              }
            }
            workgroupBarrier();

            // each thread process one block
            let b_row = col + local_id.y;
            let block = tile * ${S} + local_id.x;
            ${ne?`
            let zero_point_values_per_byte: u32 = ${Math.floor(8/t.bits)}u;
            let zero_point_bytes_per_col = (n_blocks_per_col + zero_point_values_per_byte - 1u) / zero_point_values_per_byte;
            let zero_point_byte_count = b_row * zero_point_bytes_per_col + (block / zero_point_values_per_byte);
            let zero_point_word_index = zero_point_byte_count >> 0x2u;
            let zero_point_byte_offset = zero_point_byte_count & 0x3u;
            let zero_point_sub_offset: u32 = block % zero_point_values_per_byte;
            let zero_point_bits_offset = (zero_point_byte_offset << 3) + (zero_point_sub_offset * ${t.bits}u);
            let zero_point_word = ${ne.getByOffset("zero_point_word_index")} >> zero_point_bits_offset;
            let zero_point = ${pe}((zero_point_word) & ${t.bits===2?"0x3u":"0xFu"});`:`
            // The default zero point is ${Math.pow(2,t.bits-1)} for unsigned ${t.bits}-bit quantization.
            let zero_point = ${pe}(${Math.pow(2,t.bits-1).toFixed(1)});`}
            let scale = ${O.getByOffset("b_row * n_blocks_per_col + block")};
            let b_data = ${de.getByIndices(`${de.type.indices}(b_row, block, 0)`)};
            var word_offset = local_id.x * ${t.blockSize/c};
            for (var i: u32 = 0; i < ${f}; i++) {
              let b_value = ${f===1?"b_data":"b_data[i]"};
              ${(()=>{let ie=Math.floor($/8),J="";for(let Y=0;Y<ie;Y++){let xe=Y*t.bits*4,Pe=xe+t.bits;J+=`
              ${U()}
              {${t.bits===2?`
                let half_word = b_value >> ${Y*16}u;
                let byte_lo = half_word & 0xFFu;
                let byte_hi = (half_word >> 8u) & 0xFFu;
                let spread_word = (byte_lo & 0xFu) | ((byte_lo >> 4u) << 8u) | ((byte_hi & 0xFu) << 16u) | ((byte_hi >> 4u) << 24u);
                let b_value_lower = unpack4xU8(spread_word & 0x03030303u);
                let b_value_upper = unpack4xU8((spread_word >> 2u) & 0x03030303u);`:`
                let b_value_lower = unpack4xU8((b_value >> ${xe}u) & 0x0F0F0F0Fu);
                let b_value_upper = unpack4xU8((b_value >> ${Pe}u) & 0x0F0F0F0Fu);`}
                let b_quantized_values = mat2x4<${pe}>(${Array.from({length:4},(Be,Ue)=>`${pe}(b_value_lower[${Ue}]), ${pe}(b_value_upper[${Ue}])`).join(", ")});
                let b_dequantized_values = (b_quantized_values - mat2x4<${pe}>(${Array(8).fill("zero_point").join(",")})) * scale;
                inter_results[local_id.y][local_id.x] += ${Array.from({length:2},(Be,Ue)=>`${`dot(a_data${Ue}, b_dequantized_values[${Ue}])`}`).join(" + ")};
              }
              word_offset += ${8/c};`}return J})()}
            }
            workgroupBarrier();
          }

          if (local_idx < ${_}) {
            var output_value: ${X.type.value} = ${X.type.value}(0);
            for (var b = 0u; b < ${k}; b++) {
              output_value += inter_results[local_idx][b];
            }
            if (col + local_idx < uniforms.output_shape[2])
            {
              ${X.setByIndices(`${X.type.indices}(batch, row, col + local_idx)`,"output_value")}
            }
          }
        }`};return{name:"BlockwiseMatMulNBits32",shaderCache:{hint:`${t.blockSize};${c};${f};${k};${_}`,inputDependencies:Array(e.length).fill("rank")},getRunData:()=>({outputs:[{dims:b,dataType:h}],dispatchGroup:{x:T},programUniforms:C}),getShaderSource:V}},Of=(e,t)=>{Bd(e.inputs,t),t.blockSize===32&&e.adapterInfo.isVendor("intel")&&e.adapterInfo.isArchitecture("gen-12lp")?e.compute(Rd(e.inputs,t)):e.compute(Md(e.inputs,t))},Bf=e=>$e(e)}),xb=q(()=>{"use strict";ae(),ue(),le(),Nd=e=>{if(!e||e.length<1)throw new Error("Too few inputs");if(e[0].dataType!==1&&e[0].dataType!==10)throw new Error("Input type must be float or float16.");if(e.length>=2){let t=e[0].dims.length*2===e[1].dims[0];if(e.length===4&&(t=e[3].dims[0]*2===e[1].dims[0]),!t)throw new Error("The pads should be a 1D tensor of shape [2 * input_rank] or [2 * num_axes].")}},Dd=(e,t,r)=>{let i="";for(let n=t-1;n>=0;--n)i+=`
            k = i32(${e.indicesGet("indices",n)}) - ${ee("uniforms.pads",n,r)};
            if (k < 0) {
              break;
            }
            if (k >= i32(${ee("uniforms.x_shape",n,t)})) {
              break;
            }
            offset += k * i32(${ee("uniforms.x_strides",n,t)});
        `;return`
          value = ${e.type.value}(uniforms.constant_value);
          for (var i = 0; i < 1; i++) {
            var offset = 0;
            var k = 0;
            ${i}
            value = x[offset];
          }
      `},Pd=(e,t,r)=>{let i="";for(let n=t-1;n>=0;--n)i+=`
                k = i32(${e.indicesGet("indices",n)}) - ${ee("uniforms.pads",n,r)};
                if (k < 0) {
                  k = -k;
                }
                {
                  let _2n_1 = 2 * (i32(${ee("uniforms.x_shape",n,t)}) - 1);
                  k = k % _2n_1;
                  if(k >= i32(${ee("uniforms.x_shape",n,t)})) {
                    k = _2n_1 - k;
                  }
                }
                offset += k * i32(${ee("uniforms.x_strides",n,t)});
            `;return`
              var offset = 0;
              var k = 0;
              ${i}
              value = x[offset];
          `},Ud=(e,t,r)=>{let i="";for(let n=t-1;n>=0;--n)i+=`
                k = i32(${e.indicesGet("indices",n)}) - ${ee("uniforms.pads",n,r)};
                if (k < 0) {
                  k = 0;
                }
                if (k >= i32(${ee("uniforms.x_shape",n,t)})) {
                  k = i32(${ee("uniforms.x_shape",n,t)}) - 1;
                }
                offset += k * i32(${ee("uniforms.x_strides",n,t)});
            `;return`
              var offset = 0;
              var k = 0;
              ${i}
              value = x[offset];
          `},qd=(e,t,r)=>{let i="";for(let n=t-1;n>=0;--n)i+=`
                k = i32(${e.indicesGet("indices",n)}) - ${ee("uniforms.pads",n,r)};
                if (k < 0)  {
                  k += i32(${ee("uniforms.x_shape",n,t)}]);
                }
                if (k >= i32(${ee("uniforms.x_shape",n,t)})) {
                  k -= i32(${ee("uniforms.x_shape",n,t)});
                }
                offset += k * i32(${ee("uniforms.x_strides",n,t)});
            `;return`
              var offset = 0;
              var k = 0;
              ${i}
              value = x[offset];
          `},Ld=(e,t,r)=>{switch(r.mode){case 0:return Dd(e,t,r.pads.length);case 1:return Pd(e,t,r.pads.length);case 2:return Ud(e,t,r.pads.length);case 3:return qd(e,t,r.pads.length);default:throw new Error("Invalid mode")}},Wd=(e,t)=>{let r=R.padShape(e[0].dims.slice(),t.pads),i=e[0].dims,n=R.size(r),s=[{type:12,data:n},{type:6,data:t.pads}],a=e.length>=3&&e[2].data;t.mode===0&&s.push({type:a?e[2].dataType:1,data:t.value}),s.push(...te(e[0].dims,r));let u=["rank"],l=d=>{let h=Q("output",e[0].dataType,r.length),c=N("x",e[0].dataType,i.length),f=c.type.value,b=Ld(h,i.length,t),y=[{name:"output_size",type:"u32"},{name:"pads",type:"i32",length:t.pads.length}];return t.mode===0&&y.push({name:"constant_value",type:a?f:"f32"}),`
            ${d.registerUniforms(y).declareVariables(c,h)}
            ${d.mainStart()}
            ${d.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}

            let indices = ${h.offsetToIndices("global_idx")};

            var value = ${f}(0);
            ${b}
            output[global_idx] = value;
        }`};return{name:"Pad",shaderCache:{hint:`${t.mode}${a}`,inputDependencies:u},getRunData:()=>({outputs:[{dims:r,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(R.size(r)/64)},programUniforms:s}),getShaderSource:l}},Vd=(e,t)=>{if(e.length>1){let r=e[1].getBigInt64Array(),i=e.length>=3&&e[2].data?e[2].dataType===10?e[2].getUint16Array()[0]:e[2].getFloat32Array()[0]:0,n=e[0].dims.length,s=new Int32Array(2*n).fill(0);if(e.length>=4){let u=e[3].getBigInt64Array();for(let l=0;l<u.length;l++)s[Number(u[l])]=Number(r[l]),s[Number(u[l])+n]=Number(r[l+u.length])}else r.forEach((u,l)=>s[Number(l)]=Number(u));let a=[];return s.forEach(u=>a.push(u)),{mode:t.mode,value:i,pads:a}}else return t},Mf=(e,t)=>{Nd(e.inputs);let r=Vd(e.inputs,t);e.compute(Wd(e.inputs,r),{inputs:[0]})}}),kb=q(()=>{"use strict";rt(),ae(),ue(),le(),Ar=e=>{if(Oe.webgpu.validateInputContent&&(!e||e.length!==1))throw new Error("Pool ops requires 1 input.")},Wn=(e,t,r)=>{let i=t.format==="NHWC",n=e.dims.slice();i&&n.splice(1,0,n.pop());let s=Object.hasOwnProperty.call(t,"dilations"),a=t.kernelShape.slice(),u=t.strides.slice(),l=s?t.dilations.slice():[],d=t.pads.slice();xi.adjustPoolAttributes(r,n,a,u,l,d);let h=xi.computePoolOutputShape(r,n,u,l,a,d,t.autoPad,t.ceilMode),c=Object.assign({},t);s?Object.assign(c,{kernelShape:a,strides:u,pads:d,dilations:l,cacheKey:t.cacheKey}):Object.assign(c,{kernelShape:a,strides:u,pads:d,cacheKey:t.cacheKey});let f=h.slice();return f.push(f.splice(1,1)[0]),[c,i?f:h]},Vn=(e,t)=>{let r=t.format==="NHWC",i=R.size(e),n=R.size(t.kernelShape),s=[{type:12,data:i},{type:12,data:n}],a=[{name:"outputSize",type:"u32"},{name:"kernelSize",type:"u32"}];if(t.kernelShape.length<=2){let u=t.kernelShape[t.kernelShape.length-1],l=t.strides[t.strides.length-1],d=t.pads[t.pads.length/2-1],h=t.pads[t.pads.length-1],c=!!(d+h);s.push({type:12,data:u},{type:12,data:l},{type:12,data:d},{type:12,data:h}),a.push({name:"kw",type:"u32"},{name:"sw",type:"u32"},{name:"pwStart",type:"u32"},{name:"pwEnd",type:"u32"});let f=!1;if(t.kernelShape.length===2){let b=t.kernelShape[t.kernelShape.length-2],y=t.strides[t.strides.length-2],_=t.pads[t.pads.length/2-2],k=t.pads[t.pads.length-2];f=!!(_+k),s.push({type:12,data:b},{type:12,data:y},{type:12,data:_},{type:12,data:k}),a.push({name:"kh",type:"u32"},{name:"sh",type:"u32"},{name:"phStart",type:"u32"},{name:"phEnd",type:"u32"})}return[s,a,!0,c,f]}else{if(r)throw new Error("Pooling with kernelShape.length > 2 is not supported for NHWC format.");let u=R.computeStrides(t.kernelShape);s.push({type:12,data:u},{type:12,data:t.pads},{type:12,data:t.strides}),a.push({name:"kernelStrides",type:"u32",length:u.length},{name:"pads",type:"u32",length:t.pads.length},{name:"strides",type:"u32",length:t.strides.length});let l=t.pads.reduce((d,h)=>d+h);return[s,a,!!l,!1,!1]}},Gn=(e,t,r,i,n,s,a,u,l,d,h,c)=>{let f=n.format==="NHWC",b=t.type.value,y=Q("output",t.type.tensor,i);if(n.kernelShape.length<=2){let _="",k="",$="",w=r-(f?2:1);if(h?_=`
                for (var i: u32 = 0u; i < uniforms.kw; i++) {
                  xIndices[${w}] = indices[${w}] * uniforms.sw - uniforms.pwStart + i;
                  if (xIndices[${w}] < 0 || xIndices[${w}]
                      >= uniforms.x_shape[${w}]) {
                    pad++;
                    continue;
                  }
                  let x_val = x[${t.indicesToOffset("xIndices")}];
                  ${s}
                }`:_=`
                for (var i: u32 = 0u; i < uniforms.kw; i++) {
                  xIndices[${w}] = indices[${w}] * uniforms.sw - uniforms.pwStart + i;
                  let x_val = x[${t.indicesToOffset("xIndices")}];
                  ${s}
                }`,n.kernelShape.length===2){let I=r-(f?3:2);c?k=`
                for (var j: u32 = 0u; j < uniforms.kh; j++) {
                  xIndices[${I}] = indices[${I}] * uniforms.sh - uniforms.phStart + j;
                  if (xIndices[${I}] < 0 || xIndices[${I}] >= uniforms.x_shape[${I}]) {
                    pad += i32(uniforms.kw);
                    continue;
                  }
              `:k=`
                for (var j: u32 = 0u; j < uniforms.kh; j++) {
                  xIndices[${I}] = indices[${I}] * uniforms.sh - uniforms.phStart + j;
                `,$=`
              }
            `}return`
            ${e.registerUniforms(l).declareVariables(t,y)}

            ${e.mainStart()}
              ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}

              let indices = ${y.offsetToIndices("global_idx")};
              var xIndices = ${y.offsetToIndices("global_idx")};

              var value = ${b}(${u});
              var pad = 0;
              ${k}
              ${_}
              ${$}
              ${a}

              output[global_idx] = value;
            }`}else{if(f)throw new Error("Pooling with kernelShape.length > 2 is not supported for NHWC format.");let _=n.kernelShape.length,k=n.pads.length,$="";return d?$=`
                if (xIndices[j] >= uniforms.x_shape[j]) {
                  pad++;
                  isPad = true;
                  break;
                }
              }
              if (!isPad) {
                let x_val = x[${t.indicesToOffset("xIndices")}];
                ${s}
              }`:$=`
              }
              let x_val = x[${t.indicesToOffset("xIndices")}];
              ${s}
            `,`
            ${e.registerUniforms(l).declareVariables(t,y)}

            ${e.mainStart()}
              ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
              let indices = ${y.offsetToIndices("global_idx")};
              var xIndices = ${y.offsetToIndices("global_idx")};

              var offsets: array<u32, ${_}>;

              var value = ${b}(${u});
              var pad = 0;
              var isPad = false;

              for (var i: u32 = 0u; i < uniforms.kernelSize; i++) {
                var offset = i;
                for (var j = 0u; j < ${_-1}u; j++) {
                  offsets[j] = offset / ${ee("uniforms.kernelStrides","j",_)};
                  offset -= offsets[j] * ${ee("uniforms.kernelStrides","j",_)};
                }
                offsets[${_-1}] = offset;

                isPad = false;
                for (var j = ${r-_}u; j < ${r}u; j++) {
                  xIndices[j] = indices[j] * ${ee("uniforms.strides",`j - ${r-_}u`,_)}
                    + offsets[j - ${r-_}u] - ${ee("uniforms.pads","j - 2u",k)};
                  ${$}
              }
              ${a}

              output[global_idx] = value;
            }`}},Hn=e=>`${e.format};${e.ceilMode};${e.autoPad};${e.kernelShape.length}`,Gd=e=>`${Hn(e)};${e.countIncludePad}`,Hd=e=>`${Hn(e)};${e.storageOrder};${e.dilations}`,Fn=e=>({format:e.format,autoPad:["NOTSET","VALID","SAME_UPPER","SAME_LOWER"][e.auto_pad],ceilMode:e.ceil_mode,kernelShape:e.kernel_shape,strides:e.strides,pads:e.pads}),jn=(e,t,r,i)=>{let[n,s]=Wn(t,i,r),a=N("x",t.dataType,t.dims.length),u=a.type.value,l="value += x_val;",d="";n.countIncludePad?d+=`value /= ${u}(uniforms.kernelSize);`:d+=`value /= ${u}(i32(uniforms.kernelSize) - pad);`;let[h,c,f,b,y]=Vn(s,n);h.push(...te(t.dims,s));let _=["rank"];return{name:e,shaderCache:{hint:`${i.cacheKey};${f};${b};${y}`,inputDependencies:_},getRunData:()=>({outputs:[{dims:s,dataType:t.dataType}],dispatchGroup:{x:Math.ceil(R.size(s)/64)},programUniforms:h}),getShaderSource:k=>Gn(k,a,t.dims.length,s.length,n,l,d,0,c,f,b,y)}},Rf=e=>{let t=e.count_include_pad!==0,r=Fn(e);if(r.ceilMode!==0)throw new Error("ceil_mode output-shape is computed, but ceil_mode kernel execution (padding/divisor) is not yet implemented in the WebGPU AveragePool kernel");let i={countIncludePad:t,...r,cacheKey:""};return{...i,cacheKey:Gd(i)}},Nf=(e,t)=>{Ar(e.inputs),e.compute(jn("AveragePool",e.inputs[0],!1,t))},Kn={autoPad:"",ceilMode:0,countIncludePad:!1,kernelShape:[],strides:[],pads:[],storageOrder:0,dilations:[]},Df=e=>{let t=e.format;return{format:t,...Kn,cacheKey:t}},Pf=(e,t)=>{Ar(e.inputs),e.compute(jn("GlobalAveragePool",e.inputs[0],!0,t))},Zn=(e,t,r,i)=>{let[n,s]=Wn(t,i,r),a=`
      value = max(x_val, value);
    `,u="",l=N("x",t.dataType,t.dims.length),d=["rank"],[h,c,f,b,y]=Vn(s,n);return h.push(...te(t.dims,s)),{name:e,shaderCache:{hint:`${i.cacheKey};${f};${b};${y}`,inputDependencies:d},getRunData:()=>({outputs:[{dims:s,dataType:t.dataType}],dispatchGroup:{x:Math.ceil(R.size(s)/64)},programUniforms:h}),getShaderSource:_=>Gn(_,l,t.dims.length,s.length,n,a,u,t.dataType===10?-65504:-1e5,c,f,b,y)}},Uf=(e,t)=>{Ar(e.inputs),e.compute(Zn("MaxPool",e.inputs[0],!1,t))},qf=e=>{let t=e.storage_order,r=e.dilations,i=Fn(e);if(t!==0)throw new Error("column major storage order is not yet supported for MaxPool");if(i.ceilMode!==0)throw new Error("ceil_mode output-shape is computed, but ceil_mode kernel execution (padding) is not yet implemented in the WebGPU MaxPool kernel");let n={storageOrder:t,dilations:r,...i,cacheKey:""};return{...n,cacheKey:Hd(n)}},Lf=e=>{let t=e.format;return{format:t,...Kn,cacheKey:t}},Wf=(e,t)=>{Ar(e.inputs),e.compute(Zn("GlobalMaxPool",e.inputs[0],!0,t))}}),Sb=q(()=>{"use strict";ae(),ue(),Re(),le(),Fd=(e,t)=>{if(e.length<2||e.length>3)throw new Error("DequantizeLinear requires 2 or 3 inputs.");if(e.length===3&&e[1].dims===e[2].dims)throw new Error("x-scale and x-zero-point must have the same shape.");if(e.length===3&&e[0].dataType!==e[2].dataType)throw new Error("x and x-zero-point must have the same data type.");if(e[1].dims.length!==0&&e[1].dims.length!==1&&e[1].dims.length!==e[0].dims.length)throw new Error("scale input must be a scalar, a 1D tensor, or have the same rank as the input tensor.");if(e.length>2){if(e[0].dataType!==e[2].dataType)throw new Error("x and x-zero-point must have the same data type.");if(e[1].dims.length!==e[2].dims.length)throw new Error("scale and zero-point inputs must have the same rank.");if(!e[1].dims.map((r,i)=>r===e[2].dims[i]).reduce((r,i)=>r&&i,!0))throw new Error("scale and zero-point inputs must have the same shape.")}if(t.blockSize>0){if(e[1].dims.length===0||e[1].dims.length===1&&e[1].dims[0]===1)throw new Error("blockSize must be set only for block quantization.");if(!e[1].dims.map((n,s)=>s===t.axis||n===e[0].dims[s]).reduce((n,s)=>n&&s,!0))throw new Error("For block qunatization, scale input shape to match the input shape except for the axis");if(e[1].dims.length!==e[0].dims.length)throw new Error("For block qunatization the scale input rank must be the same as the x rank.");let r=e[0].dims[t.axis],i=e[1].dims[t.axis];if(t.blockSize<Math.ceil(r/i)||t.blockSize>Math.ceil(r/(i-1)-1))throw new Error("blockSize must be with in the range [ceil(dI / Si), ceil(dI / (Si - 1) - 1)].")}},jd=(e,t)=>{let r=R.normalizeAxis(t.axis,e[0].dims.length),i=e[0].dataType,n=i===3,s=e[0].dims,a=e[1].dataType,u=R.size(s),l=i===3||i===2,d=l?[Math.ceil(R.size(e[0].dims)/4)]:e[0].dims,h=e[1].dims,c=e.length>2?e[2]:void 0,f=c?l?[Math.ceil(R.size(c.dims)/4)]:c.dims:void 0,b=h.length===0||h.length===1&&h[0]===1,y=b===!1&&h.length===1,_=Me(u),k=b&&(!l||_===4),$=k?_:1,w=k&&!l?_:1,I=N("input",l?12:i,d.length,w),S=N("scale",a,h.length),T=c?N("zero_point",l?12:i,f.length):void 0,C=Q("output",a,s.length,$),A=[I,S];T&&A.push(T);let x=[d,h];c&&x.push(f);let P=[{type:12,data:u/$},{type:12,data:r},{type:12,data:t.blockSize},...te(...x,s)],V=K=>{let H=[{name:"output_size",type:"u32"},{name:"axis",type:"u32"},{name:"block_size",type:"u32"}];return`
      ${K.registerUniforms(H).declareVariables(...A,C)}
      ${K.mainStart()}
          ${K.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
          let output_indices = ${C.offsetToIndices("global_idx")};

          // Set input x
          ${l?`
            let input = ${I.getByOffset("global_idx / 4")};
            let x_vec = ${n?"unpack4xI8(input)":"unpack4xU8(input)"};
            let x_value = ${$===1?"x_vec[global_idx % 4]":"x_vec"};`:`let x_value = ${I.getByOffset("global_idx")};`};

          // Set scale input
          ${b?`let scale_value= ${S.getByOffset("0")}`:y?`
            let scale_index = ${C.indicesGet("output_indices","uniforms.axis")};
            let scale_value= ${S.getByOffset("scale_index")};`:`
            var scale_indices: ${S.type.indices} = output_indices;
            let index = ${S.indicesGet("scale_indices","uniforms.axis")} / uniforms.block_size;
            ${S.indicesSet("scale_indices","uniforms.axis","index")};
            let scale_value= ${S.getByIndices("scale_indices")};`};

          // Set zero-point input
          ${T?b?l?`
                let zero_point_input = ${T.getByOffset("0")};
                let zero_point_vec =  ${n?"unpack4xI8(zero_point_input)":"unpack4xU8(zero_point_input)"};
                let zero_point_value= zero_point_vec[0]`:`let zero_point_value = ${T.getByOffset("0")}`:y?l?`
                let zero_point_index = ${C.indicesGet("output_indices","uniforms.axis")};
                let zero_point_input = ${T.getByOffset("zero_point_index / 4")};
                let zero_point_vec =  ${n?"unpack4xI8(zero_point_input)":"unpack4xU8(zero_point_input)"};
                let zero_point_value = zero_point_vec[zero_point_index % 4]`:`
                let zero_point_index = ${C.indicesGet("output_indices","uniforms.axis")};
                let zero_point_value = ${T.getByOffset("zero_point_index")};`:l?`
                let zero_point_offset = ${S.indicesToOffset("scale_indices")};
                let zero_point_input = ${T.getByOffset("zero_point_offset / 4")};
                let zero_point_vec = ${n?"unpack4xI8(zero_point_input)":"unpack4xU8(zero_point_input)"};
                let zero_point_value = zero_point_vec[zero_point_offset % 4];`:`let zero_point_value = ${T.getByIndices("scale_indices")};`:`let zero_point_value = ${l?n?"i32":"u32":I.type.value}(0);`};
      // Compute and write output
      ${C.setByOffset("global_idx",`${C.type.value}(x_value - zero_point_value) * scale_value`)};
      }`};return{name:"DequantizeLinear",shaderCache:{hint:t.cacheKey,inputDependencies:T?["rank","rank","rank"]:["rank","rank"]},getShaderSource:V,getRunData:()=>({outputs:[{dims:s,dataType:a}],dispatchGroup:{x:Math.ceil(u/$/64),y:1,z:1},programUniforms:P})}},Vf=(e,t)=>{Fd(e.inputs,t),e.compute(jd(e.inputs,t))},Gf=e=>$e({axis:e.axis,blockSize:e.blockSize})}),Ib=q(()=>{"use strict";rt(),ae(),le(),Kd=(e,t,r)=>{let i=e===t,n=e<t&&r<0,s=e>t&&r>0;if(i||n||s)throw new Error("Range these inputs' contents are invalid.")},Zd=(e,t,r,i)=>{let n=Math.abs(Math.ceil((t-e)/r)),s=[n],a=n,u=[{type:12,data:a},{type:i,data:e},{type:i,data:r},...te(s)],l=d=>{let h=Q("output",i,s.length),c=h.type.value,f=[{name:"outputSize",type:"u32"},{name:"start",type:c},{name:"delta",type:c}];return`
        ${d.registerUniforms(f).declareVariables(h)}
        ${d.mainStart()}
        ${d.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
        output[global_idx] = uniforms.start + ${c}(global_idx) * uniforms.delta;
      }`};return{name:"Range",shaderCache:{hint:`${i}`},getShaderSource:l,getRunData:()=>({outputs:[{dims:s,dataType:i}],dispatchGroup:{x:Math.ceil(a/64)},programUniforms:u})}},Hf=e=>{let t=0,r=0,i=0;e.inputs[0].dataType===6?(t=e.inputs[0].getInt32Array()[0],r=e.inputs[1].getInt32Array()[0],i=e.inputs[2].getInt32Array()[0]):e.inputs[0].dataType===1&&(t=e.inputs[0].getFloat32Array()[0],r=e.inputs[1].getFloat32Array()[0],i=e.inputs[2].getFloat32Array()[0]),Oe.webgpu.validateInputContent&&Kd(t,r,i),e.compute(Zd(t,r,i,e.inputs[0].dataType),{inputs:[]})}}),Tb=q(()=>{"use strict";ae(),ue(),Re(),le(),Yd=(e,t,r,i)=>{if(e!=="none"&&i!=="i32"&&i!=="u32"&&i!=="f32")throw new Error(`Input ${i} is not supported with reduction ${e}.`);let n=`{
                var oldValue = 0;
                loop {
                  let newValueF32 =`,s=`;
                  let newValue = bitcast<i32>(newValueF32);
                  let res = atomicCompareExchangeWeak(&${t}, oldValue, newValue);
                  if res.exchanged {
                    break;
                  }
                  oldValue = res.old_value;
                }
              }`;switch(e){case"none":return`${t}=${r};`;case"add":return i==="i32"||i==="u32"?`atomicAdd(&${t}, bitcast<${i}>(${r}));`:`
              ${n}bitcast<${i}>(oldValue) + (${r})${s}`;case"max":return i==="i32"||i==="u32"?`atomicMax(&${t}, bitcast<${i}>(${r}));`:`
                ${n}max(bitcast<f32>(oldValue), (${r}))${s}`;case"min":return i==="i32"||i==="u32"?`atomicMin(&${t}, bitcast<${i}>(${r}));`:`${n}min(bitcast<${i}>(oldValue), (${r}))${s}`;case"mul":return`${n}(bitcast<${i}>(oldValue) * (${r}))${s}`;default:throw new Error(`Reduction ${e} is not supported.`)}},Xd=(e,t)=>{let r=e[0].dims,i=e[1].dims,n=r,s=1,a=Math.ceil(R.sizeToDimension(i,i.length-1)/s),u=i[i.length-1],l=R.sizeFromDimension(r,u),d=[{type:12,data:a},{type:12,data:u},{type:12,data:l},...te(e[1].dims,e[2].dims,n)],h=c=>{let f=N("indices",e[1].dataType,e[1].dims.length),b=N("updates",e[2].dataType,e[2].dims.length,s),y=t.reduction!=="none"&&t.reduction!==""?yc("output",e[0].dataType,n.length):Q("output",e[0].dataType,n.length,s);return`
      ${c.registerUniform("output_size","u32").registerUniform("last_index_dimension","u32").registerUniform("num_updates_elements","u32").declareVariables(f,b,y)}
      ${c.mainStart()}
        ${c.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
  var data_offset = 0u;
  let indices_start = uniforms.last_index_dimension * global_idx;
  let indices_end = indices_start + uniforms.last_index_dimension;
  for (var i = indices_start; i < indices_end; i++) {
    var index = i32(indices[i].x);
    ${e[0].dims.length===1?`
    let element_count_dim = uniforms.output_strides;
    let dim_value = uniforms.output_shape;`:`
    let element_count_dim = uniforms.output_strides[i - indices_start];
    let dim_value = uniforms.output_shape[i - indices_start];`}
    if (index >= 0) {
      if (index >= i32(dim_value)) {
        index = i32(dim_value - 1);
      }
    } else {
      if (index < -i32(dim_value)) {
        index = 0;
      } else {
        index += i32(dim_value);
      }
    }
    data_offset += u32((u32(index) * element_count_dim));
  }

  for (var i = 0u; i < uniforms.num_updates_elements; i++) {
    let value = updates[uniforms.num_updates_elements * global_idx + i];
    ${Yd(t.reduction,"output[data_offset + i]","value",y.type.value)}
  }

      }`};return{name:"ScatterND",shaderCache:{hint:`${t.cacheKey}_${t.reduction}`,inputDependencies:["rank","rank"]},getRunData:()=>({outputs:[{dims:n,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(a/64)},programUniforms:d}),getShaderSource:h}},Ff=e=>$e({reduction:e.reduction}),jf=(e,t)=>{e.compute(Xd(e.inputs,t),{inputs:[e.inputs[1],e.inputs[2]],outputs:[]})}}),Eb=q(()=>{"use strict";ae(),ue(),Re(),le(),Qd=(e,t)=>{if(e.every(r=>r>0||(()=>{throw new Error("Resize requires scales input values to be positive")})),e.length>0){if(t.mode==="linear"){if(!(e.length===2||e.length===3||e.length===4&&e[0]===1&&e[1]===1||e.length===4&&e[0]===1&&e[3]===1||e.length===5&&e[0]===1&&e[1]===1))throw new Error(`For linear mode, Resize requires scales to be 2D, 3D, 4D with either two outermost or one innermost and
            one outermost scale values equal to 1, or 5D with two outermost scale values equal to 1`)}else if(t.mode==="cubic"&&!(e.length===2||e.length===4&&e[0]===1&&e[1]===1||e.length===4&&e[0]===1&&e[3]===1))throw new Error("Resize requires scales input size to be 2 or 4 for cubic mode")}},Jd=(e,t,r)=>{t.every(n=>n>=0&&n<r||(()=>{throw new Error("Resize requires axes input values to be positive and less than rank")}));let i=new Array(r).fill(1);return t.forEach((n,s)=>i[n]=e[s]),i},ep=(e,t,r,i,n,s)=>{let[a,u,l]=r>10?[1,2,3]:[-1,e.length>1?1:-1,-1],d=e[0].dims.length;if(a>0&&e.length>a&&e[a].dims.length>0)e[a].getFloat32Array().forEach(h=>s.push(h));else if(t.coordinateTransformMode==="tf_crop_and_resize")throw new Error("Resize requires RoI input to be specified when coordinateTransformMode is tfCropAndResize");if(u>0&&e.length>u&&e[u].dims.length===1&&e[u].dims[0]>0){if(e[u].getFloat32Array().forEach(h=>i.push(h)),i.length!==0&&i.length!==d&&r>=18&&i.length!==t.axes.length)throw new Error("Resize requires scales input size to be same as input rank or axes size for opset 18 and up");Qd(i,t),t.axes.length>0&&Jd(i,t.axes,d).forEach((h,c)=>i[c]=h)}if(l>0&&e.length>l&&e[l].dims.length===1&&e[l].dims[0]>0&&(e[l].getBigInt64Array().forEach(h=>n.push(Number(h))),n.length!==0&&n.length!==d&&r>=18&&n.length!==t.axes.length))throw new Error("Resize requires sizes input size to be same as input rank or axes size for opset 18 and up");if(t.axes.length>0){if(i.length!==0&&i.length!==t.axes.length)throw new Error('Resize requires "scales" input size to be of axes rank when axes attributes is specified');if(n.length!==0&&n.length!==t.axes.length)throw new Error('Resize requires "sizes" input size to be of rank axes rank when axes attributes is specified')}if(typeof i<"u"&&typeof n<"u"&&i.length>0&&n.length>d)throw new Error("Resize requires only of scales or sizes to be specified")},Yn=(e,t,r,i)=>`
  // The whole part and the fractional part are calculated separately due to inaccuracy of floating
  // point division. As an example, f32(21) / f32(7) may evaluate to 2.99... instead of 3, causing an
  // offset-by-one error later in floor().
  let big = (${e}) * (${t});
  let whole = ${i}(big / (${r}));
  let fract = ${i}(big % (${r})) / ${i}(${r});
  return whole + fract;
`,tp=(e,t)=>`fn getOriginalCoordinateFromResizedCoordinate(xResized: u32, xScale: f32, lengthResized: u32,
     lengthOriginal: u32, roiStart: f32, roiEnd: f32) -> ${t} { `+(()=>{switch(e){case"asymmetric":return`
          if (xScale < 1.0 || floor(xScale) != xScale) {
            return ${t}(xResized) / ${t}(xScale);
          } else {
            ${Yn("xResized","lengthOriginal","lengthResized",t)}
          }
        `;case"pytorch_half_pixel":return`if (lengthResized > 1) {
                    return (${t}(xResized) + 0.5) / ${t}(xScale) - 0.5;
                  } else {
                    return 0.0;
                  }`;case"tf_half_pixel_for_nn":return`return (${t}(xResized) + 0.5) / ${t}(xScale);`;case"align_corners":return`if (lengthResized == 1) {
                    return 0.0;
                  } else {
                    ${Yn("xResized","lengthOriginal - 1","lengthResized - 1",t)}
                  }`;case"tf_crop_and_resize":return`if (lengthResized > 1) {
                    return ${t}(roiStart) * ${t}(lengthOriginal - 1) +
                        (${t}(xResized) * ${t}(roiEnd - roiStart) * ${t}(lengthOriginal - 1)) /
                        ${t}(lengthResized - 1);
                  } else {
                    return 0.5 * ${t}(roiStart + roiEnd) * ${t}(lengthOriginal - 1);
                  }`;case"half_pixel_symmetric":return`const outputWidth = ${t}xScale * ${t}(lengthResized);
                  const adjustment = ${t}(lengthResized) / outputWidth;
                  const center = ${t}(lengthOriginal) / 2;
                  const offset = center * (1 - adjustment);
                  return offset + ((${t}(xResized) + 0.5) / ${t}(xScale)) - 0.5;`;case"half_pixel":return`return ((${t}(xResized) + 0.5) / ${t}(xScale)) - 0.5;`;default:throw new Error(`Coordinate transform mode ${e} is not supported`)}})()+"}",rp=(e,t,r)=>`fn getNearestPixelFromOriginal(xOriginal: ${r}, isDownSample: bool) -> ${r} {`+(()=>{switch(e){case"round_prefer_ceil":return"if (fract(xOriginal) == 0.5) {             return ceil(xOriginal);           } else {             return round(xOriginal);           }";case"floor":return"return floor(xOriginal);";case"ceil":return"return ceil(xOriginal);";case"round_prefer_floor":return"if (fract(xOriginal) == 0.5) {                     return floor(xOriginal);                   } else {                     return round(xOriginal);                   }";default:if(t<11)return"if (isDownSample)                     {                       return ceil(xOriginal);                     } else {                       return xOriginal;                     }";throw new Error(`Nearest mode ${e} is not supported`)}})()+"}",ip=(e,t,r)=>{let i=new Array(r).fill(0).concat(new Array(r).fill(1)),n=e.length===0?i:e.slice();return t.length>0?(t.forEach((s,a)=>{i[s]=n[a],i[a+r]=n[t.length+a]}),i):n},np=(e,t,r,i)=>{let n=[];if(r.length>0)if(i.length>0){if(e.forEach(s=>n.push(s)),Math.max(...i)>e.length)throw new Error("axes is out of bound");i.forEach((s,a)=>n[s]=r[a])}else r.forEach(s=>n.push(s));else{if(t.length===0)throw new Error("Resize requires either scales or sizes.");n=e.map((s,a)=>Math.round(s*t[a]))}return n},ap=(e,t,r)=>{let i=(()=>{switch(r.keepAspectRatioPolicy){case"not_larger":return r.axes.length>0?Math.min(...r.axes.map(s=>t[s]),Number.MAX_VALUE):Math.min(...t,Number.MAX_VALUE);case"not_smaller":return r.axes.length>0?Math.max(...r.axes.map(s=>t[s]),Number.MIN_VALUE):Math.max(...t,Number.MIN_VALUE);default:throw new Error(`Keep aspect ratio policy ${r.keepAspectRatioPolicy} is not supported`)}})();t.fill(1,0,t.length);let n=e.slice();return r.axes.length>0?(r.axes.forEach(s=>t[s]=i),r.axes.forEach(s=>n[s]=Math.round(e[s]*t[s]))):(t.fill(i,0,t.length),n.forEach((s,a)=>n[a]=Math.round(s*t[a]))),n},sp=(e,t,r,i,n)=>`
    fn calculateOriginalIndicesFromOutputIndices(output_indices: ${e.type.indices}) -> array<${e.type.value}, ${r.length}> {
      var original_indices: array<${e.type.value}, ${r.length}>;
      for (var i:u32 = 0; i < ${r.length}; i++) {
        var output_index = ${e.indicesGet("output_indices","i")};
        var scale = ${ee("uniforms.scales","i",i)};
        var roi_low = ${ee("uniforms.roi","i",n)};
        var roi_hi = ${ee("uniforms.roi",`i + ${t.length}`,n)};
        if (scale == 1.0) {
          original_indices[i] = ${e.type.value}(output_index);
        } else {
          var input_shape_i = ${ee("uniforms.input_shape","i",t.length)};
          var output_shape_i = ${ee("uniforms.output_shape","i",r.length)};
          original_indices[i] = getOriginalCoordinateFromResizedCoordinate(output_index, scale, output_shape_i,
                                                                           input_shape_i, roi_low, roi_hi);
        }
      }
      return original_indices;
    }`,op=(e,t,r,i,n,s,a)=>`
    fn calculateInputIndicesFromOutputIndices(output_indices: ${t.type.indices}) -> ${e.type.indices} {
      var input_indices: ${e.type.indices};
      for (var i:u32 = 0; i < ${i.length}; i++) {
        var output_index = ${t.indicesGet("output_indices","i")};
        var input_index: u32;
        var scale = ${ee("uniforms.scales","i",n)};
        if (scale == 1.0) {
          input_index = output_index;
        } else {
          var roi_low = ${ee("uniforms.roi","i",s)};
          var roi_hi = ${ee("uniforms.roi",`i + ${r.length}`,s)};
          var input_shape_i = ${ee("uniforms.input_shape","i",r.length)};
          var output_shape_i = ${ee("uniforms.output_shape","i",i.length)};
          var original_idx = getOriginalCoordinateFromResizedCoordinate(output_index, scale, output_shape_i,
                                                                        input_shape_i, roi_low, roi_hi);
          if (!${a} || (original_idx >= 0 && original_idx < ${t.type.value}(input_shape_i))) {
            if (original_idx < 0) {
              input_index = 0;
            } else if (original_idx > ${t.type.value}(input_shape_i - 1)) {
              input_index = input_shape_i - 1;
            } else {
              input_index = u32(getNearestPixelFromOriginal(original_idx, scale < 1));
            }
          } else {
            input_index = u32(original_idx);
          }
        }
        ${e.indicesSet("input_indices","i","input_index")}
      }
      return input_indices;
    }`,up=(e,t)=>`
    fn checkInputIndices(input_indices: ${e.type.indices}) -> bool {
      for (var i:u32 = 0; i < ${t.length}; i++) {
        var input_index = ${e.indicesGet("input_indices","i")};
        if (input_index < 0 || input_index >= ${ee("uniforms.input_shape","i",t.length)}) {
          return false;
        }
      }
      return true;
    }`,Xn=(e,t,r,i)=>e.rank>i?`
    ${e.indicesSet("input_indices",t,"channel")};
    ${e.indicesSet("input_indices",r,"batch")};
`:"",lp=(e,t,r,i,n)=>{let[s,a,u,l]=r.length===2?[-1,0,1,-1]:[0,2,3,1],d=e.type.value;return`
    fn getInputValue(batch: u32, channel: u32, row: u32, col: u32) -> ${d} {
      var input_indices: ${e.type.indices};
      ${e.indicesSet("input_indices",a,`max(0, min(row, ${r[a]} - 1))`)};
      ${e.indicesSet("input_indices",u,`max(0, min(col, ${r[u]} - 1))`)};
      ${Xn(e,l,s,2)}
      return ${e.getByIndices("input_indices")};
    }

    fn bilinearInterpolation(output_indices: ${t.type.indices}) -> ${d} {
      var originalIndices = calculateOriginalIndicesFromOutputIndices(output_indices);
      var row:${d} = originalIndices[${a}];
      var col:${d} = originalIndices[${u}];
      ${i?`if (row < 0 || row > (${r[a]} - 1) || col < 0 || col > (${r[u]} - 1)) {
        return ${n};
      }`:""};
      row = max(0, min(row, ${r[a]} - 1));
      col = max(0, min(col, ${r[u]} - 1));
      var row1: u32 = u32(row);
      var col1: u32 = u32(col);
      var row2: u32 = u32(row + 1);
      var col2: u32 = u32(col + 1);
      var channel: u32 = ${r.length>2?`u32(originalIndices[${l}])`:"0"};
      var batch: u32 =  ${r.length>2?`u32(originalIndices[${s}])`:"0"};
      var x11: ${d} = getInputValue(batch, channel, row1, col1);
      var x12: ${d} = getInputValue(batch, channel, row1, col2);
      var x21: ${d} = getInputValue(batch, channel, row2, col1);
      var x22: ${d} = getInputValue(batch, channel, row2, col2);
      var dx1: ${d} = abs(row - ${d}(row1));
      var dx2: ${d} = abs(${d}(row2) - row);
      var dy1: ${d} = abs(col - ${d}(col1));
      var dy2: ${d} = abs(${d}(col2) - col);
      if (row1 == row2) {
        dx1 = 0.5;
        dx2 = 0.5;
      }
      if (col1 == col2) {
        dy1 = 0.5;
        dy2 = 0.5;
      }
      return (x11 * dx2 * dy2 + x12 * dx2 * dy1 + x21 * dx1 * dy2 + x22 * dx1 * dy1);
    }`},dp=(e,t,r,i,n,s,a,u,l,d)=>{let h=r.length===2,c=!0,[f,b]=h?[0,1]:c?[2,3]:[1,2],y=e.type.value,_=k=>{let $=k===f?"row":"col";return`
      fn ${$}CubicInterpolation(input_indices: ${e.type.indices}, output_indices: ${t.type.indices}) -> ${y} {
        var output_index = ${t.indicesGet("output_indices",k)};
        var originalIdx: ${y} = getOriginalCoordinateFromResizedCoordinate(output_index, ${n[k]},
        ${i[k]}, ${r[k]}, ${s[k]}, ${s[k]} + ${r.length});
        var fractOriginalIdx: ${y} = originalIdx - floor(originalIdx);
        var coefs = getCubicInterpolationCoefs(fractOriginalIdx);

        if (${u} && (originalIdx < 0 || originalIdx > (${r[k]} - 1))) {
          return ${l};
        }
        var data: array<${y}, 4> = array<${y}, 4>(0.0, 0.0, 0.0, 0.0);
        for (var i: i32 = -1; i < 3; i++) {
          var ${$}: ${y} = originalIdx + ${y}(i);
          if (${$} < 0 || ${$} >= ${r[k]}) {
            ${d?`coefs[i + 1] = 0.0;
                        continue;`:u?`return ${l};`:`${$} = max(0, min(${$}, ${r[k]} - 1));`};
          }
        var input_indices_copy: ${e.type.indices} = input_indices;
          ${e.indicesSet("input_indices_copy",k,`u32(${$})`)};
          data[i + 1] = ${k===f?e.getByIndices("input_indices_copy"):"rowCubicInterpolation(input_indices_copy, output_indices)"};
        }
        return cubicInterpolation1D(data, coefs);
      }`};return`
    ${_(f)};
    ${_(b)};
  fn getCubicInterpolationCoefs(s: ${y}) -> array<${y}, 4> {
    var absS = abs(s);
    var coeffs: array<${y}, 4> = array<${y}, 4>(0.0, 0.0, 0.0, 0.0);
    var oneMinusAbsS: ${y} = 1.0 - absS;
    var twoMinusAbsS: ${y} = 2.0 - absS;
    var onePlusAbsS: ${y} = 1.0 + absS;
    coeffs[0] = ((${a} * onePlusAbsS - 5 * ${a}) * onePlusAbsS + 8 * ${a}) * onePlusAbsS - 4 * ${a};
    coeffs[1] = ((${a} + 2) * absS - (${a} + 3)) * absS * absS + 1;
    coeffs[2] = ((${a} + 2) * oneMinusAbsS - (${a} + 3)) * oneMinusAbsS * oneMinusAbsS + 1;
    coeffs[3] = ((${a} * twoMinusAbsS - 5 * ${a}) * twoMinusAbsS + 8 * ${a}) * twoMinusAbsS - 4 * ${a};
    return coeffs;
  }

  fn cubicInterpolation1D(x: array<${y}, 4>, coefs: array<${y}, 4>) -> ${y} {
    var coefsSum: ${y} = coefs[0] + coefs[1] + coefs[2] + coefs[3];
    return (x[0] * coefs[0] + x[1] * coefs[1]+ x[2] * coefs[2]+ x[3] * coefs[3]) / coefsSum;
  }

  fn bicubicInterpolation(output_indices: ${t.type.indices}) -> ${y} {
    var input_indices: ${e.type.indices} = output_indices;
    return colCubicInterpolation(input_indices, output_indices);
  }
    `},pp=(e,t,r,i,n)=>{let[s,a,u,l,d]=r.length===3?[-1,0,1,2,-1]:[0,2,3,4,1],h=e.type.value;return`
    fn getInputValue(batch: u32, channel: u32, depth:u32, height: u32, width: u32) -> ${h} {
      var input_indices: ${e.type.indices};
      ${e.indicesSet("input_indices",a,`max(0, min(depth, ${r[a]} - 1))`)};
      ${e.indicesSet("input_indices",u,`max(0, min(height, ${r[u]} - 1))`)};
      ${e.indicesSet("input_indices",l,`max(0, min(width, ${r[l]} - 1))`)};
      ${Xn(e,d,s,3)}
      return ${e.getByIndices("input_indices")};
    }

    fn trilinearInterpolation(output_indices: ${t.type.indices}) -> ${h} {
      var originalIndices = calculateOriginalIndicesFromOutputIndices(output_indices);
      var depth:${h} = originalIndices[${a}];
      var height:${h} = originalIndices[${u}];
      var width:${h} = originalIndices[${l}];
      ${i?`if (depth < 0 || depth > (${r[a]} - 1) || height < 0 || height > (${r[u]} - 1) || width < 0 || (width > ${r[l]} - 1)) {
      return ${n};
        }`:""};

    depth = max(0, min(depth, ${r[a]} - 1));
      height = max(0, min(height, ${r[u]} - 1));
      width = max(0, min(width, ${r[l]} - 1));
      var depth1: u32 = u32(depth);
      var height1: u32 = u32(height);
      var width1: u32 = u32(width);
      var depth2: u32 = u32(depth + 1);
      var height2: u32 = u32(height + 1);
      var width2: u32 = u32(width + 1);
      var channel: u32 = ${r.length>3?`u32(originalIndices[${d}])`:"0"};
      var batch: u32 =  ${r.length>3?`u32(originalIndices[${s}])`:"0"};

      var x111: ${h} = getInputValue(batch, channel, depth1, height1, width1);
      var x112: ${h} = getInputValue(batch, channel, depth1, height1, width2);
      var x121: ${h} = getInputValue(batch, channel, depth1, height2, width1);
      var x122: ${h} = getInputValue(batch, channel, depth1, height2, width2);
      var x211: ${h} = getInputValue(batch, channel, depth2, height1, width1);
      var x212: ${h} = getInputValue(batch, channel, depth2, height1, width2);
      var x221: ${h} = getInputValue(batch, channel, depth2, height2, width1);
      var x222: ${h} = getInputValue(batch, channel, depth2, height2, width2);
      var dx1: ${h} = abs(depth - ${h}(depth1));
      var dx2: ${h} = abs(${h}(depth2) - depth);
      var dy1: ${h} = abs(height - ${h}(height1));
      var dy2: ${h} = abs(${h}(height2) - height);
      var dz1: ${h} = abs(width - ${h}(width1));
      var dz2: ${h} = abs(${h}(width2) - width);
      if (depth1 == depth2) {
        dx1 = 0.5;
        dx2 = 0.5;
      }
      if (height1 == height2) {
        dy1 = 0.5;
        dy2 = 0.5;
      }
      if (width1 == width2) {
        dz1 = 0.5;
        dz2 = 0.5;
      }
      return (x111 * dx2 * dy2 * dz2 + x112 * dx2 * dy2 * dz1 + x121 * dx2 * dy1 *dz2 + x122 * dx2 * dy1 * dz1 +
              x211 * dx1 * dy2 * dz2 + x212 * dx1 * dy2 * dz1 + x221 * dx1 * dy1 *dz2 + x222 * dx1 * dy1 * dz1);
    }`},cp=(e,t,r,i,n,s)=>{let a=e.dims,u=ip(s,t.axes,a.length),l=np(a,i,n,t.axes),d=i.slice();i.length===0&&(d=a.map((w,I)=>w===0?1:l[I]/w),t.keepAspectRatioPolicy!=="stretch"&&(l=ap(a,d,t)));let h=Q("output",e.dataType,l.length),c=N("input",e.dataType,a.length),f=R.size(l),b=a.length===l.length&&a.every((w,I)=>w===l[I]),y=t.coordinateTransformMode==="tf_crop_and_resize",_=t.extrapolationValue,k=c.type.value,$=w=>`
      ${b?"":`
      ${tp(t.coordinateTransformMode,k)};
      ${(()=>{switch(t.mode){case"nearest":return`
              ${up(c,a)};
              ${rp(t.nearestMode,r,k)};
              ${op(c,h,a,l,d.length,u.length,y)};
              `;case"linear":return`
              ${sp(h,a,l,d.length,u.length)};
              ${(()=>{if(a.length===2||a.length===4)return`${lp(c,h,a,y,_)}`;if(a.length===3||a.length===5)return`${pp(c,h,a,y,_)}`;throw Error("Linear mode only supports input dims 2, 3, 4 and 5 are supported in linear mode.")})()};
            `;case"cubic":return`
            ${(()=>{if(a.length===2||a.length===4)return`${dp(c,h,a,l,d,u,t.cubicCoeffA,y,t.extrapolationValue,t.excludeOutside)}`;throw Error("Cubic mode only supports input dims 2 and 4 are supported in linear mode.")})()};
            `;default:throw Error("Invalid resize mode")}})()};
      `}
      ${w.registerUniform("output_size","u32").registerUniform("scales","f32",d.length).registerUniform("roi","f32",u.length).declareVariables(c,h)}
      ${w.mainStart()}
        ${w.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
        ${b?"output[global_idx] = input[global_idx];":`
        let output_indices = ${h.offsetToIndices("global_idx")};
        var input_indices: ${c.type.indices};
        ${(()=>{switch(t.mode){case"nearest":return`input_indices = calculateInputIndicesFromOutputIndices(output_indices);
                if (checkInputIndices(input_indices)) {
                  output[global_idx] = ${c.getByIndices("input_indices")};
                } else {
                  output[global_idx] = ${t.extrapolationValue};
                }`;case"linear":return`output[global_idx] = ${a.length===2||a.length===4?"bilinearInterpolation":"trilinearInterpolation"}(output_indices);`;case"cubic":return"output[global_idx] = bicubicInterpolation(output_indices);";default:throw Error(`Unsupported resize mode: ${t.mode}`)}})()};
`}
      }`;return{name:"Resize",shaderCache:{hint:`${t.cacheKey}|${r}|${d.length>0?t.mode==="cubic"?d:d.length:""}|${n.length>0?n:""}|${u.length>0?u:""}|${b}|${t.mode==="nearest"?a.length:a}`,inputDependencies:["rank"]},getShaderSource:$,getRunData:()=>({outputs:[{dims:l,dataType:e.dataType}],dispatchGroup:{x:Math.ceil(f/64)},programUniforms:[{type:12,data:f},{type:1,data:d},{type:1,data:u},...te(a,l)]})}},hp=e=>{let t=e.customDataBuffer;return new Uint32Array(t.buffer,t.byteOffset,1)[0]},Kf=(e,t)=>{let r=[],i=[],n=[],s=hp(e);if(t.antialias!==0)throw Error("Only default value (0) for Antialias attribute is supported");ep(e.inputs,t,s,r,i,n),e.compute(cp(e.inputs[0],t,s,r,i,n),{inputs:[0]})},Zf=e=>{let t=e.antialias,r=e.axes,i=e.coordinateTransformMode,n=e.cubicCoeffA,s=e.excludeOutside!==0,a=e.extrapolationValue,u=e.keepAspectRatioPolicy,l=e.mode,d=e.nearestMode===""?"simple":e.nearestMode;return $e({antialias:t,axes:r,coordinateTransformMode:i,cubicCoeffA:n,excludeOutside:s,extrapolationValue:a,keepAspectRatioPolicy:u,mode:l,nearestMode:d})}}),zb=q(()=>{"use strict";ae(),ue(),le(),fp=e=>{if(!e||e.length<3)throw new Error("layerNorm requires at least 3 inputs.");let t=e[0],r=e[1],i=e[2];if(t.dataType!==r.dataType||t.dataType!==i.dataType)throw new Error("All inputs must have the same data type");if(t.dims.length!==3&&t.dims.length!==2)throw new Error("Input must be 2D or 3D");if(r.dims.length!==3&&r.dims.length!==2)throw new Error("Skip must be 2D or 3D");let n=t.dims[t.dims.length-1],s=t.dims[t.dims.length-2];if(r.dims[r.dims.length-1]!==n)throw new Error("Skip must have the same hidden size as input");if(r.dims[r.dims.length-2]!==s)throw new Error("Skip must have the same sequence length as input");if(i.dims.length!==1)throw new Error("Gamma must be 1D");if(i.dims[i.dims.length-1]!==n)throw new Error("Gamma must have the same hidden size as input");if(e.length>3){let a=e[3];if(a.dims.length!==1)throw new Error("Beta must be 1D");if(a.dims[a.dims.length-1]!==n)throw new Error("Beta must have the same hidden size as input")}if(e.length>4){let a=e[4];if(a.dims.length!==1)throw new Error("Bias must be 1D");if(a.dims[a.dims.length-1]!==n)throw new Error("Bias must have the same hidden size as input")}},mp=(e,t,r,i)=>{let n=t.simplified,s=e[0].dims,a=R.size(s),u=s,l=a,d=s.slice(-1)[0],h=i?s.slice(0,-1).concat(1):[],c=!n&&e.length>3,f=e.length>4,b=i&&r>1,y=i&&r>2,_=r>3,k=64,$=Me(d),w=[{type:12,data:l},{type:12,data:$},{type:12,data:d},{type:1,data:t.epsilon}],I=T=>{let C=[{name:"output_size",type:"u32"},{name:"components",type:"u32"},{name:"hidden_size",type:"u32"},{name:"epsilon",type:"f32"}],A=[N("x",e[0].dataType,e[0].dims,$),N("skip",e[1].dataType,e[1].dims,$),N("gamma",e[2].dataType,e[2].dims,$)];c&&A.push(N("beta",e[3].dataType,e[3].dims,$)),f&&A.push(N("bias",e[4].dataType,e[4].dims,$)),A.push(Q("output",e[0].dataType,u,$)),b&&A.push(Q("mean_output",1,h)),y&&A.push(Q("inv_std_output",1,h)),_&&A.push(Q("input_skip_bias_sum",e[0].dataType,u,$));let x=We(e[0].dataType),P=We(1,$);return`

      ${T.registerUniforms(C).declareVariables(...A)}
      var<workgroup> sum_shared : array<${P}, ${k}>;
      var<workgroup> sum_squared_shared : array<${P}, ${k}>;

      ${T.mainStart([k,1,1])}
        let ix = local_id.x;
        let iy = global_id.x / ${k};

        let hidden_size_vectorized: u32 = uniforms.hidden_size / uniforms.components;
        var stride = hidden_size_vectorized / ${k};
        let offset = ix * stride + iy * hidden_size_vectorized;
        let offset1d = stride * ix;
        if (ix == ${k-1}) {
          stride = hidden_size_vectorized - stride * ix;
        }
        for (var i: u32 = 0; i < stride; i++) {
          let skip_value = skip[offset + i];
          let bias_value = ${f?"bias[offset1d + i]":x+"(0.0)"};
          let input_value = x[offset + i];
          let value = input_value + skip_value + bias_value;
          ${_?"input_skip_bias_sum[offset + i] = value;":""}
          output[offset + i] = value;
          let f32_value = ${mr(x,$,"value")};
          sum_shared[ix] += f32_value;
          sum_squared_shared[ix] += f32_value * f32_value;
        }
        workgroupBarrier();

        var reduce_size : u32 = ${k};
        for (var curr_size = reduce_size >> 1;  curr_size > 0; curr_size = reduce_size >> 1) {
          reduce_size = curr_size + (reduce_size & 1);
          if (ix < curr_size) {
            sum_shared[ix] += sum_shared[ix + reduce_size];
            sum_squared_shared[ix] += sum_squared_shared[ix + reduce_size];
          }
          workgroupBarrier();
        }

        let sum = sum_shared[0];
        let square_sum = sum_squared_shared[0];
        let mean = ${Vt("sum",$)} / f32(uniforms.hidden_size);
        let inv_std_dev = inverseSqrt(${Vt("square_sum",$)} / f32(uniforms.hidden_size) ${n?"":"- mean * mean"} + uniforms.epsilon);
        ${b?"mean_output[global_idx] = mean;":""}
        ${y?"inv_std_output[global_idx] = inv_std_dev;":""}

        for (var i: u32 = 0; i < stride; i++) {
          output[offset + i] = (output[offset + i] ${n?"":`- ${x}(mean)`}) *
            ${x}(inv_std_dev) * gamma[offset1d + i]
            ${c?"+ beta[offset1d + i]":""};
        }
      }`},S=[{dims:u,dataType:e[0].dataType}];return r>1&&S.push({dims:h,dataType:1}),r>2&&S.push({dims:h,dataType:1}),r>3&&S.push({dims:s,dataType:e[0].dataType}),{name:"SkipLayerNormalization",shaderCache:{hint:`${$};${b};${y};${_}`,inputDependencies:e.map((T,C)=>"type")},getShaderSource:I,getRunData:()=>({outputs:S,dispatchGroup:{x:Math.ceil(l/d)},programUniforms:w})}},Yf=(e,t)=>{fp(e.inputs);let r=[0];e.outputCount>1&&r.push(-3),e.outputCount>2&&r.push(-3),e.outputCount>3&&r.push(3),e.compute(mp(e.inputs,t,e.outputCount,!1),{outputs:r})}}),Cb=q(()=>{"use strict";ae(),ue(),Re(),le(),gp=(e,t)=>{if(!e||e.length<1)throw new Error("too few inputs");if(t.axes.length!==0){if(t.axes.length!==t.starts.length||t.axes.length!==t.ends.length)throw new Error("axes, starts and ends must have the same length")}else if(t.starts.length!==t.ends.length)throw new Error("starts and ends must have the same length");e.slice(1).forEach((r,i)=>{if(e[i+1].dataType!==6&&e[i+1].dataType!==7)throw new Error(`Input ${i} must be an array of int32 or int64`)})},Or=(e,t)=>{let r=[];if(e.length>t)if(e[t].dataType===7)e[t].getBigInt64Array().forEach(i=>r.push(Number(i)));else if(e[t].dataType===6)e[t].getInt32Array().forEach(i=>r.push(Number(i)));else throw new Error(`Input ${t} must be an array of int32 or int64`);return r},yp=(e,t)=>{if(e.length>1){let r=Or(e,1),i=Or(e,2),n=Or(e,3);return n.length===0&&(n=[...Array(e[0].dims.length).keys()]),$e({starts:r,ends:i,axes:n})}else return t},Qn=(e,t,r,i,n)=>{let s=e;return e<0&&(s+=r[i[t]]),n[t]<0?Math.max(0,Math.min(s,r[i[t]]-1)):Math.max(0,Math.min(s,r[i[t]]))},bp=(e,t,r)=>`fn calculateInputIndices(output_indices: ${t.type.indices}) -> ${e.type.indices} {
          var input_indices: ${e.type.indices};
          var carry = 0u;
          for (var i = ${r.length-1}; i >= 0; i--) {
            let input_shape_i = ${ee("uniforms.input_shape","i",r.length)};
            let steps_i = ${ee("uniforms.steps","i",r.length)};
            let signs_i = ${ee("uniforms.signs","i",r.length)};
            let starts_i = ${ee("uniforms.starts","i",r.length)};
            var output_index = ${t.indicesGet("output_indices","i")};
            var input_index = output_index * steps_i + starts_i + carry;
            carry = input_index / input_shape_i;
            input_index = input_index % input_shape_i;
            if (signs_i < 0) {
              input_index = input_shape_i - input_index - 1u + starts_i;
            }
            ${e.indicesSet("input_indices","i","input_index")};
          }
          return input_indices;
      }`,_p=(e,t)=>{let r=e[0].dims,i=R.size(r),n=t.axes.length>0?R.normalizeAxes(t.axes,r.length):[...Array(r.length).keys()],s=Or(e,4);s.forEach($=>$!==0||(()=>{throw new Error("step cannot be 0")})),s.length===0&&(s=Array(n.length).fill(1));let a=t.starts.map(($,w)=>Qn($,w,r,n,s)),u=t.ends.map(($,w)=>Qn($,w,r,n,s));if(n.length!==a.length||n.length!==u.length)throw new Error("start, ends and axes should have the same number of elements");if(n.length!==r.length)for(let $=0;$<r.length;++$)n.includes($)||(a.splice($,0,0),u.splice($,0,r[$]),s.splice($,0,1));let l=s.map($=>Math.sign($));s.forEach(($,w,I)=>{if($<0){let S=(u[w]-a[w])/$,T=a[w],C=T+S*s[w];a[w]=C,u[w]=T,I[w]=-$}});let d=r.slice(0);n.forEach(($,w)=>{d[$]=Math.ceil((u[$]-a[$])/s[$])});let h={dims:d,dataType:e[0].dataType},c=Q("output",e[0].dataType,d.length),f=N("input",e[0].dataType,e[0].dims.length),b=R.size(d),y=[{name:"outputSize",type:"u32"},{name:"starts",type:"u32",length:a.length},{name:"signs",type:"i32",length:l.length},{name:"steps",type:"u32",length:s.length}],_=[{type:12,data:b},{type:12,data:a},{type:6,data:l},{type:12,data:s},...te(e[0].dims,d)],k=$=>`
      ${$.registerUniforms(y).declareVariables(f,c)}
        ${bp(f,c,r)}
        ${$.mainStart()}
          ${$.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.outputSize")}
          let output_indices = ${c.offsetToIndices("global_idx")};
          let input_indices = calculateInputIndices(output_indices);
          ${c.setByOffset("global_idx",f.getByIndices("input_indices"))}
      }`;return{name:"Slice",shaderCache:{hint:`${l.length}_${a.length}_${s.length}`,inputDependencies:["rank"]},getShaderSource:k,getRunData:()=>({outputs:[h],dispatchGroup:{x:Math.ceil(i/64)},programUniforms:_})}},Xf=(e,t)=>{gp(e.inputs,t);let r=yp(e.inputs,t);e.compute(_p(e.inputs,r),{inputs:[0]})},Qf=e=>{let t=e.starts,r=e.ends,i=e.axes;return $e({starts:t,ends:r,axes:i})}}),Ab=q(()=>{"use strict";ae(),ue(),Re(),Gt(),le(),wp=e=>{if(!e||e.length!==1)throw new Error("Softmax op requires 1 input.")},$p=(e,t)=>{let r=e.inputs[0],i=r.dims,n=R.size(i),s=i.length,a=R.normalizeAxis(t.axis,s),u=a<i.length-1,l,d=[];u?(d=Array.from({length:s},(A,x)=>x),d[a]=s-1,d[s-1]=a,l=e.compute(Xe(r,d),{inputs:[r],outputs:[-1]})[0]):l=r;let h=l.dims,c=h[s-1],f=n/c,b=Me(c),y=c/b,_=64;f===1&&(_=256);let k=(A,x)=>x===4?`max(max(${A}.x, ${A}.y), max(${A}.z, ${A}.w))`:x===2?`max(${A}.x, ${A}.y)`:x===3?`max(max(${A}.x, ${A}.y), ${A}.z)`:A,$=N("x",l.dataType,l.dims,b),w=Q("result",l.dataType,l.dims,b),I=$.type.value,S=We(l.dataType)==="f32"?`var threadMax = ${I}(-3.4028234663852886e+38f);`:`var threadMax = ${I}(-65504.0h);`,T=A=>`
      var<workgroup> rowMaxShared : ${I};
      var<workgroup> rowSumShared : ${I};
      var<workgroup> threadShared : array<${I}, ${_}>;

      fn getValue(row: i32, col: i32, row_stride: i32) -> ${I} {
        let index = row * row_stride + col;
        return x[index];
      }

      fn setValue(row: i32, col: i32, row_stride: i32, value: ${I}) {
        let index = row * row_stride + col;
        result[index] = value;
      }
      ${A.registerUniform("packedCols","i32").declareVariables($,w)}
      ${A.mainStart(_)}
        let gindex = i32(global_idx);
        let lindex = i32(local_idx);
        const wg = ${_};
        let row = gindex / wg;
        let cols = uniforms.packedCols;
        let row_stride : i32 = uniforms.packedCols;

        // find the rows max
        ${S}
        for (var col = lindex; col < cols; col += wg) {
          let value = getValue(row, col, row_stride);
          threadMax = max(threadMax, value);
        }
        if (lindex < cols) {
          threadShared[lindex] = threadMax;
        }
        workgroupBarrier();

        var reduceSize = min(cols, wg);
        for (var currSize = reduceSize >> 1;  currSize > 0; currSize = reduceSize >> 1) {
          reduceSize = currSize + (reduceSize & 1);
          if (lindex < currSize) {
            threadShared[lindex] = max(threadShared[lindex], threadShared[lindex + reduceSize]);
          }
          workgroupBarrier();
        }
        if (lindex == 0) {
          rowMaxShared = ${I}(${k("threadShared[0]",b)});
        }
        workgroupBarrier();

        // find the rows sum
        var threadSum = ${I}(0.0);
        for (var col = lindex; col < cols; col += wg) {
          let subExp = exp(getValue(row, col, row_stride) - rowMaxShared);
          threadSum += subExp;
        }
        threadShared[lindex] = threadSum;
        workgroupBarrier();

        for (var currSize = wg >> 1;  currSize > 0; currSize = currSize >> 1) {
          if (lindex < currSize) {
            threadShared[lindex] = threadShared[lindex] + threadShared[lindex + currSize];
          }
          workgroupBarrier();
        }
        if (lindex == 0) {
          rowSumShared = ${I}(${Vt("threadShared[0]",b)});
        }
        workgroupBarrier();

        // calculate final value for each element in the row
        for (var col = lindex; col < cols; col += wg) {
          var value = exp(getValue(row, col, row_stride) - rowMaxShared) / rowSumShared;
          // max operation protects against NaN since all values should be >=0
          value = max(value, ${I}(0.0));
          setValue(row, col, row_stride, value);
        }
      }`,C=e.compute({name:"Softmax",shaderCache:{hint:`${b};${_}`,inputDependencies:["type"]},getRunData:()=>({outputs:[{dims:h,dataType:l.dataType}],dispatchGroup:{x:f},programUniforms:[{type:6,data:y}]}),getShaderSource:T},{inputs:[l],outputs:[u?-1:0]})[0];u&&e.compute(Xe(C,d),{inputs:[C]})},Jf=(e,t)=>{wp(e.inputs),$p(e,t)},em=e=>$e({axis:e.axis})}),Ob=q(()=>{"use strict";ae(),ue(),le(),Jn=e=>Array.from(e.getBigInt64Array(),Number),vp=e=>{if(!e||e.length!==2)throw new Error("Tile requires 2 inputs.");if(e[0].dataType!==1&&e[0].dataType!==10&&e[0].dataType!==6&&e[0].dataType!==12)throw new Error("Tile only support float, float16, int32, and uint32 data types");if(e[1].dataType!==7)throw new Error("Tile `repeats` input should be of int64 data type");if(e[1].dims.length!==1)throw new Error("Tile `repeats` input should be 1-D");if(Jn(e[1]).length!==e[0].dims.length)throw new Error("Tile `repeats` input should have same number of elements as rank of input data tensor")},xp=(e,t)=>{let r=[];for(let i=0;i<e.length;++i)r.push(e[i]*t[i]);return r},kp=(e,t)=>{let r=e[0].dims,i=t??Jn(e[1]),n=xp(r,i),s=R.size(n),a=e[0].dataType,u=N("input",a,r.length),l=Q("output",a,n.length),d=h=>`
      const inputShape = ${u.indices(...r)};
      ${h.registerUniform("output_size","u32").declareVariables(u,l)}
      ${h.mainStart()}
      ${h.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.output_size")}
      let output_indices = ${l.offsetToIndices("global_idx")};
      var input_indices: ${u.type.indices};
      for (var i = 0; i < ${r.length}; i++) {
        let input_dim_i = ${u.indicesGet("uniforms.input_shape","i")};
        let input_dim_value = ${l.indicesGet("output_indices","i")}  % input_dim_i;

        ${u.indicesSet("input_indices","i","input_dim_value")}
      }
      ${l.setByOffset("global_idx",u.getByIndices("input_indices"))}
    }`;return{name:"Tile",shaderCache:{hint:`${i}`,inputDependencies:["rank"]},getRunData:()=>({outputs:[{dims:n,dataType:e[0].dataType}],dispatchGroup:{x:Math.ceil(s/64)},programUniforms:[{type:12,data:s},...te(e[0].dims,n)]}),getShaderSource:d}},tm=e=>{vp(e.inputs),e.compute(kp(e.inputs),{inputs:[0]})}}),Bb=q(()=>{"use strict";ae(),ue(),le(),Sp=(e,t,r,i,n)=>{let s=Q("output_data",n,r.length,4),a=N("a_data",t[1].dataType,t[1].dims.length,4),u=N("b_data",t[2].dataType,t[2].dims.length,4),l=N("c_data",t[0].dataType,t[0].dims.length,4),d,h=(c,f,b)=>`select(${f}, ${c}, ${b})`;if(!i)d=s.setByOffset("global_idx",h(a.getByOffset("global_idx"),u.getByOffset("global_idx"),l.getByOffset("global_idx")));else{let c=(f,b,y="")=>{let _=`a_data[index_a${b}][component_a${b}]`,k=`b_data[index_b${b}][component_b${b}]`,$=`bool(c_data[index_c${b}] & (0xffu << (component_c${b} * 8)))`;return`
            let output_indices${b} = ${s.offsetToIndices(`global_idx * 4u + ${b}u`)};
            let offset_a${b} = ${a.broadcastedIndicesToOffset(`output_indices${b}`,s)};
            let offset_b${b} = ${u.broadcastedIndicesToOffset(`output_indices${b}`,s)};
            let offset_c${b} = ${l.broadcastedIndicesToOffset(`output_indices${b}`,s)};
            let index_a${b} = offset_a${b} / 4u;
            let index_b${b} = offset_b${b} / 4u;
            let index_c${b} = offset_c${b} / 4u;
            let component_a${b} = offset_a${b} % 4u;
            let component_b${b} = offset_b${b} % 4u;
            let component_c${b} = offset_c${b} % 4u;
            ${f}[${b}] = ${y}(${h(_,k,$)});
          `};n===9?d=`
            var data = vec4<u32>(0);
            ${c("data",0,"u32")}
            ${c("data",1,"u32")}
            ${c("data",2,"u32")}
            ${c("data",3,"u32")}
            output_data[global_idx] = dot(vec4<u32>(0x1, 0x100, 0x10000, 0x1000000), vec4<u32>(data));`:d=`
            ${c("output_data[global_idx]",0)}
            ${c("output_data[global_idx]",1)}
            ${c("output_data[global_idx]",2)}
            ${c("output_data[global_idx]",3)}
          `}return`
        ${e.registerUniform("vec_size","u32").declareVariables(l,a,u,s)}
        ${e.mainStart()}
        ${e.guardAgainstOutOfBoundsWorkgroupSizes("uniforms.vec_size")}
        ${d}
      }`},Ip=e=>{let t=e[1].dims,r=e[2].dims,i=e[0].dims,n=e[1].dataType,s=!(R.areEqual(t,r)&&R.areEqual(r,i)),a=t,u=R.size(t);if(s){let d=gr.calcShape(gr.calcShape(t,r,!1),i,!1);if(!d)throw new Error("Can't perform where op on the given tensors");a=d,u=R.size(a)}let l=Math.ceil(u/4);return{name:"Where",shaderCache:{inputDependencies:["rank","rank","rank"]},getShaderSource:d=>Sp(d,e,a,s,n),getRunData:()=>({outputs:[{dims:a,dataType:n}],dispatchGroup:{x:Math.ceil(u/64/4)},programUniforms:[{type:12,data:l},...te(i,t,r,a)]})}},rm=e=>{e.compute(Ip(e.inputs))}}),Mb=q(()=>{"use strict";jy(),Ma(),Ky(),Zy(),Yy(),Xy(),Qy(),ib(),ab(),sb(),ob(),ub(),lb(),db(),pb(),cb(),hb(),fb(),mb(),gb(),yb(),bb(),_b(),wb(),$b(),vb(),vf(),xb(),kb(),Sb(),Ib(),Tb(),Ba(),Eb(),Tf(),zb(),Cb(),Ab(),Sf(),Ob(),Gt(),Ra(),Bb(),im=new Map([["Abs",[Fc]],["Acos",[jc]],["Acosh",[Kc]],["Add",[zh]],["ArgMax",[Wc,la]],["ArgMin",[Lc,la]],["Asin",[Zc]],["Asinh",[Yc]],["Atan",[Xc]],["Atanh",[Qc]],["Attention",[Vc]],["AveragePool",[Nf,Rf]],["BatchNormalization",[Gc]],["BiasAdd",[Hc]],["BiasSplitGelu",[Eh]],["Cast",[eh,Jc]],["Ceil",[rh]],["Clip",[th]],["Concat",[Uh,qh]],["Conv",[ma,fa]],["ConvTranspose",[Yh,Zh]],["Cos",[ih]],["Cosh",[nh]],["CumSum",[Xh,Qh]],["DepthToSpace",[Jh,ef]],["DequantizeLinear",[Vf,Gf]],["DFT",[tf,rf]],["Div",[Ch]],["Einsum",[nf,af]],["Elu",[ah,Nr]],["Equal",[Ah]],["Erf",[sh]],["Exp",[oh]],["Expand",[sf]],["FastGelu",[of]],["Floor",[uh]],["FusedConv",[ma,fa]],["Gather",[lf,uf]],["GatherElements",[mf,ff]],["GatherBlockQuantized",[cf,hf]],["GatherND",[df,pf]],["Gelu",[lh]],["Gemm",[yf,gf]],["GlobalAveragePool",[Pf,Df]],["GlobalMaxPool",[Wf,Lf]],["Greater",[Rh]],["GreaterOrEqual",[Dh]],["GridSample",[bf,_f]],["GroupQueryAttention",[Ef]],["HardSigmoid",[yh,gh]],["HardSwish",[bh]],["InstanceNormalization",[zf]],["LayerNormalization",[Cf]],["LeakyRelu",[dh,Nr]],["Less",[Nh]],["LessOrEqual",[Ph]],["Log",[Ih]],["MatMul",[Af]],["MatMulNBits",[Of,Bf]],["MaxPool",[Uf,qf]],["Mul",[Oh]],["MultiHeadAttention",[$f,wf]],["Neg",[ch]],["Not",[ph]],["Pad",[Mf]],["Pow",[Bh]],["QuickGelu",[Th,Nr]],["Range",[Hf]],["Reciprocal",[hh]],["ReduceMin",[Nc]],["ReduceMean",[Ac]],["ReduceMax",[Rc]],["ReduceSum",[Pc]],["ReduceProd",[Dc]],["ReduceL1",[Oc]],["ReduceL2",[Bc]],["ReduceLogSum",[qc]],["ReduceLogSumExp",[Mc]],["ReduceSumSquare",[Uc]],["Relu",[fh]],["Resize",[Kf,Zf]],["RotaryEmbedding",[If]],["ScatterND",[jf,Ff]],["Sigmoid",[mh]],["Sin",[_h]],["Sinh",[wh]],["Slice",[Xf,Qf]],["SkipLayerNormalization",[Yf]],["Split",[xf,kf]],["Sqrt",[$h]],["Softmax",[Jf,em]],["Sub",[Mh]],["Tan",[vh]],["Tanh",[xh]],["ThresholdedRelu",[Sh,Nr]],["Tile",[tm]],["Transpose",[_c,wc]],["Where",[rm]]])}),Rb=q(()=>{"use strict";rt(),Ct(),le(),nm=class{constructor(e){this.backend=e,this.repo=new Map,this.attributesBound=!1}getArtifact(e){return this.repo.get(e)}setArtifact(e,t){this.repo.set(e,t)}run(e,t,r,i,n){mt(e.programInfo.name);let s=this.backend.device,a=this.backend.getComputePassEncoder();this.backend.writeTimestamp(this.backend.pendingDispatchNumber*2);let u=[];for(let d of t)u.push({binding:u.length,resource:{buffer:d.buffer}});for(let d of r)u.push({binding:u.length,resource:{buffer:d.buffer}});n&&u.push({binding:u.length,resource:n});let l=s.createBindGroup({layout:e.computePipeline.getBindGroupLayout(0),entries:u,label:e.programInfo.name});if(this.backend.sessionStatus==="capturing"){let d={kernelId:this.backend.currentKernelId,computePipeline:e.computePipeline,bindGroup:l,dispatchGroup:i};this.backend.capturedCommandList.get(this.backend.currentSessionId).push(d)}a.setPipeline(e.computePipeline),a.setBindGroup(0,l),a.dispatchWorkgroups(...i),this.backend.writeTimestamp(this.backend.pendingDispatchNumber*2+1),this.backend.pendingDispatchNumber++,(this.backend.pendingDispatchNumber>=this.backend.maxDispatchNumber||this.backend.queryType==="at-passes")&&this.backend.endComputePass(),this.backend.pendingDispatchNumber>=this.backend.maxDispatchNumber&&this.backend.flush(),tt(e.programInfo.name)}dispose(){}build(e,t){mt(e.name);let r=this.backend.device,i=[];[{feature:"shader-f16",extension:"f16"},{feature:"subgroups",extension:"subgroups"}].forEach(d=>{r.features.has(d.feature)&&i.push(`enable ${d.extension};`)});let n=bc(t,this.backend.device.limits),s=e.getShaderSource(n),a=`${i.join(`
`)}
${n.additionalImplementations}
${s}`,u=r.createShaderModule({code:a,label:e.name});be("verbose",()=>`[WebGPU] ${e.name} shader code: ${a}`);let l=r.createComputePipeline({compute:{module:u,entryPoint:"main"},layout:"auto",label:e.name});return tt(e.name),{programInfo:e,computePipeline:l,uniformVariablesInfo:n.variablesInfo}}normalizeDispatchGroupSize(e){let t=typeof e=="number"?e:e.x,r=typeof e=="number"?1:e.y||1,i=typeof e=="number"?1:e.z||1,n=this.backend.device.limits.maxComputeWorkgroupsPerDimension;if(t<=n&&r<=n&&i<=n)return[t,r,i];let s=t*r*i,a=Math.ceil(Math.sqrt(s));if(a>n){if(a=Math.ceil(Math.cbrt(s)),a>n)throw new Error("Total dispatch size exceeds WebGPU maximum.");return[a,a,a]}else return[a,a,1]}}}),am={};br(am,{WebGpuBackend:()=>sm});Nb=q(()=>{"use strict";rt(),ae(),Ct(),hc(),Hy(),Mb(),Rb(),Tp=(e,t)=>{if(t.length!==e.length)throw new Error(`inputDependencies length ${t.length} is not equal to inputTensors length ${e.length}.`);let r=[];for(let i=0;i<e.length;++i){let n=e[i].dataType;switch(t[i]){case"none":{r.push("");break}case"type":{r.push(`${n}`);break}case"rank":{let s=e[i].dims.length;r.push(`${n};${s}`);break}case"dims":{let s=e[i].dims.join(",");r.push(`${n};${s}`);break}default:throw new Error(`unsupported input dependency: ${t[i]}`)}}return r.join("|")},Ep=(e,t,r)=>{let i=e.name;return e.shaderCache?.hint&&(i+="["+e.shaderCache.hint+"]"),i+=":"+r+`:${Tp(t,e.shaderCache?.inputDependencies??new Array(t.length).fill("dims"))}`,i},zp=class{constructor(e){e&&(this.architecture=e.architecture,this.vendor=e.vendor)}isArchitecture(e){return this.architecture===e}isVendor(e){return this.vendor===e}},sm=class{constructor(){this.currentSessionId=null,this.currentKernelId=null,this.commandEncoder=null,this.computePassEncoder=null,this.maxDispatchNumber=16,this.pendingDispatchNumber=0,this.pendingKernels=[],this.pendingQueries=new Map,this.sessionStatus="default",this.capturedCommandList=new Map,this.capturedPendingKernels=new Map,this.sessionExternalDataMapping=new Map}get currentKernelCustomData(){if(this.currentKernelId===null)throw new Error("currentKernelCustomData(): currentKernelId is null. (should not happen)");let e=this.kernelCustomData.get(this.currentKernelId);return e||(e={},this.kernelCustomData.set(this.currentKernelId,e)),e}async initialize(e,t){this.env=e;let r=[],i={requiredLimits:{maxComputeWorkgroupStorageSize:t.limits.maxComputeWorkgroupStorageSize,maxComputeWorkgroupsPerDimension:t.limits.maxComputeWorkgroupsPerDimension,maxStorageBufferBindingSize:t.limits.maxStorageBufferBindingSize,maxBufferSize:t.limits.maxBufferSize,maxComputeInvocationsPerWorkgroup:t.limits.maxComputeInvocationsPerWorkgroup,maxComputeWorkgroupSizeX:t.limits.maxComputeWorkgroupSizeX,maxComputeWorkgroupSizeY:t.limits.maxComputeWorkgroupSizeY,maxComputeWorkgroupSizeZ:t.limits.maxComputeWorkgroupSizeZ},requiredFeatures:r},n=u=>t.features.has(u)&&r.push(u)&&!0;n("chromium-experimental-timestamp-query-inside-passes")||n("timestamp-query"),n("shader-f16"),n("subgroups"),this.device=await t.requestDevice(i);let s=t,a=t.info??(typeof s.requestAdapterInfo=="function"?await s.requestAdapterInfo():void 0);this.adapterInfo=new zp(a),this.gpuDataManager=gc(this),this.programManager=new nm(this),this.kernels=new Map,this.kernelPersistentData=new Map,this.kernelCustomData=new Map,za(e.logLevel,!!e.debug),this.device.onuncapturederror=u=>{u.error instanceof GPUValidationError&&console.error(`An uncaught WebGPU validation error was raised: ${u.error.message}`)},Object.defineProperty(this.env.webgpu,"device",{value:this.device,writable:!1,enumerable:!0,configurable:!0}),Object.defineProperty(this.env.webgpu,"adapter",{value:t,writable:!1,enumerable:!0,configurable:!1}),this.setQueryType()}dispose(){typeof this.querySet<"u"&&this.querySet.destroy(),this.gpuDataManager.dispose(),this.device&&this.env?.webgpu&&this.device.lost.then(()=>{delete this.env.webgpu.device})}getCommandEncoder(){return this.commandEncoder||(this.commandEncoder=this.device.createCommandEncoder()),this.commandEncoder}getComputePassEncoder(){if(!this.computePassEncoder){let e=this.getCommandEncoder(),t={};this.queryType==="at-passes"&&(t.timestampWrites={querySet:this.querySet,beginningOfPassWriteIndex:this.pendingDispatchNumber*2,endOfPassWriteIndex:this.pendingDispatchNumber*2+1}),this.computePassEncoder=e.beginComputePass(t)}return this.computePassEncoder}endComputePass(){this.computePassEncoder&&(this.computePassEncoder.end(),this.computePassEncoder=null)}flush(){if(!this.commandEncoder)return;mt(),this.endComputePass();let e;this.queryType!=="none"&&(this.commandEncoder.resolveQuerySet(this.querySet,0,this.pendingDispatchNumber*2,this.queryResolveBuffer,0),e=this.device.createBuffer({size:this.pendingDispatchNumber*2*8,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST}),this.pendingQueries.set(e,this.pendingKernels),this.pendingKernels=[],this.commandEncoder.copyBufferToBuffer(this.queryResolveBuffer,0,e,0,this.pendingDispatchNumber*2*8)),this.device.queue.submit([this.commandEncoder.finish()]),this.gpuDataManager.refreshPendingBuffers(),this.commandEncoder=null,this.pendingDispatchNumber=0,this.queryType!=="none"&&e.mapAsync(GPUMapMode.READ).then(()=>{let t=new BigUint64Array(e.getMappedRange()),r=this.pendingQueries.get(e);for(let i=0;i<t.length/2;i++){let n=r[i],s=n.kernelId,a=this.kernels.get(s),u=a.kernelType,l=a.kernelName,d=n.programName,h=n.inputTensorViews,c=n.outputTensorViews,f=t[i*2],b=t[i*2+1];typeof this.queryTimeBase>"u"&&(this.queryTimeBase=f);let y=Number(f-this.queryTimeBase),_=Number(b-this.queryTimeBase);if(!Number.isSafeInteger(y)||!Number.isSafeInteger(_))throw new RangeError("incorrect timestamp range");if(this.env.webgpu.profiling?.ondata)this.env.webgpu.profiling.ondata({version:1,inputsMetadata:h.map(k=>({dims:k.dims,dataType:zt(k.dataType)})),outputsMetadata:c.map(k=>({dims:k.dims,dataType:zt(k.dataType)})),kernelId:s,kernelType:u,kernelName:l,programName:d,startTime:y,endTime:_});else{let k="";h.forEach((w,I)=>{k+=`input[${I}]: [${w.dims}] | ${zt(w.dataType)}, `});let $="";c.forEach((w,I)=>{$+=`output[${I}]: [${w.dims}] | ${zt(w.dataType)}, `}),console.log(`[profiling] kernel "${s}|${u}|${l}|${d}" ${k}${$}start time: ${y} ns, execution time: ${_-y} ns`)}qr("GPU",`${d}::${f}::${b}`)}e.unmap(),this.pendingQueries.delete(e)}),tt()}run(e,t,r,i,n,s){mt(e.name);let a=[];for(let w=0;w<t.length;++w){let I=t[w].data;if(I===0)continue;let S=this.gpuDataManager.get(I);if(!S)throw new Error(`no GPU data for input: ${I}`);a.push(S)}let{outputs:u,dispatchGroup:l,programUniforms:d}=e.getRunData(t),h=r.length===0?u.map((w,I)=>I):r;if(h.length!==u.length)throw new Error(`Output size ${h.length} must be equal to ${u.length}.`);let c=[],f=[];for(let w=0;w<u.length;++w){if(!Number.isInteger(h[w])||h[w]<-3||h[w]>=s)throw new Error(`Invalid output index: ${h[w]}`);if(h[w]===-3)continue;let I=h[w]===-1,S=h[w]===-2,T=I||S?n(u[w].dataType,u[w].dims):i(h[w],u[w].dataType,u[w].dims);if(c.push(T),T.data===0)continue;let C=this.gpuDataManager.get(T.data);if(!C)throw new Error(`no GPU data for output: ${T.data}`);if(I&&this.temporaryData.push(C),S){let A=this.kernelPersistentData.get(this.currentKernelId);A||(A=[],this.kernelPersistentData.set(this.currentKernelId,A)),A.push(C)}f.push(C)}if(a.length!==t.length||f.length!==c.length){if(f.length===0)return tt(e.name),c;throw new Error(`Program ${e.name} has zero-sized tensor(s) in inputs or outputs. This is not supported now.`)}let b;if(d){let w=0,I=[];d.forEach(A=>{let x=typeof A.data=="number"?[A.data]:A.data;if(x.length===0)return;let P=A.type===10?2:4,V,K;A.type===10?(K=x.length>4?16:x.length>2?8:x.length*P,V=x.length>4?16:P*x.length):(K=x.length<=2?x.length*P:16,V=16),w=Math.ceil(w/K)*K,I.push(w);let H=A.type===10?8:4;w+=x.length>4?Math.ceil(x.length/H)*V:x.length*P});let S=16;w=Math.ceil(w/S)*S;let T=new ArrayBuffer(w);d.forEach((A,x)=>{let P=I[x],V=typeof A.data=="number"?[A.data]:A.data;if(A.type===6)new Int32Array(T,P,V.length).set(V);else if(A.type===12)new Uint32Array(T,P,V.length).set(V);else if(A.type===10)new Uint16Array(T,P,V.length).set(V);else if(A.type===1)new Float32Array(T,P,V.length).set(V);else throw new Error(`Unsupported uniform type: ${zt(A.type)}`)});let C=this.gpuDataManager.create(w,GPUBufferUsage.COPY_DST|GPUBufferUsage.UNIFORM);this.device.queue.writeBuffer(C.buffer,0,T,0,w),this.gpuDataManager.release(C.id),b={offset:0,size:w,buffer:C.buffer}}let y=this.programManager.normalizeDispatchGroupSize(l),_=y[1]===1&&y[2]===1,k=Ep(e,t,_),$=this.programManager.getArtifact(k);if($||($=this.programManager.build(e,y),this.programManager.setArtifact(k,$),be("info",()=>`[artifact] key: ${k}, programName: ${e.name}`)),d&&$.uniformVariablesInfo){if(d.length!==$.uniformVariablesInfo.length)throw new Error(`Uniform variables count mismatch: expect ${$.uniformVariablesInfo.length}, got ${d.length} in program "${$.programInfo.name}".`);for(let w=0;w<d.length;w++){let I=d[w],S=I.type,T=typeof I.data=="number"?1:I.data.length,[C,A]=$.uniformVariablesInfo[w];if(S!==C||T!==A)throw new Error(`Uniform variable ${w} mismatch: expect type ${C} with size ${A}, got type ${S} with size ${T} in program "${$.programInfo.name}".`)}}if(be("info",()=>`[ProgramManager] run "${e.name}" (key=${k}) with ${y[0]}x${y[1]}x${y[2]}`),this.queryType!=="none"||this.sessionStatus==="capturing"){let w={kernelId:this.currentKernelId,programName:$.programInfo.name,inputTensorViews:t,outputTensorViews:c};this.pendingKernels.push(w),this.sessionStatus==="capturing"&&this.capturedPendingKernels.get(this.currentSessionId).push(w)}return this.programManager.run($,a,f,y,b),tt(e.name),c}upload(e,t){this.gpuDataManager.upload(e,t)}memcpy(e,t){this.gpuDataManager.memcpy(e,t)}async download(e,t){await this.gpuDataManager.download(e,t)}alloc(e){return this.gpuDataManager.create(e).id}free(e){return this.gpuDataManager.release(e)}createKernel(e,t,r,i){let n=im.get(e);if(!n)throw new Error(`kernel not implemented: ${e}`);let s={kernelType:e,kernelName:i,kernelEntry:n[0],attributes:[n[1],r]};this.kernels.set(t,s)}releaseKernel(e){let t=this.kernelPersistentData.get(e);if(t){for(let r of t)this.gpuDataManager.release(r.id);this.kernelPersistentData.delete(e)}this.kernelCustomData.delete(e),this.kernels.delete(e)}computeKernel(e,t,r){let i=this.kernels.get(e);if(!i)throw new Error(`kernel not created: ${e}`);let n=i.kernelType,s=i.kernelName,a=i.kernelEntry,u=i.attributes;if(this.currentKernelId!==null)throw new Error(`kernel "[${n}] ${s}" is not allowed to be called recursively`);this.currentKernelId=e,u[0]&&(u[1]=u[0](u[1]),u[0]=void 0),be("info",()=>`[WebGPU] Start to run kernel "[${n}] ${s}"...`);let l=this.env.debug;this.temporaryData=[];try{return l&&this.device.pushErrorScope("validation"),a(t,u[1]),0}catch(d){return r.push(Promise.resolve(`[WebGPU] Kernel "[${n}] ${s}" failed. ${d}`)),1}finally{l&&r.push(this.device.popErrorScope().then(d=>d?`GPU validation error for kernel "[${n}] ${s}": ${d.message}`:null));for(let d of this.temporaryData)this.gpuDataManager.release(d.id);this.temporaryData=[],this.currentKernelId=null}}registerBuffer(e,t,r,i){let n=this.sessionExternalDataMapping.get(e);n||(n=new Map,this.sessionExternalDataMapping.set(e,n));let s=n.get(t),a=this.gpuDataManager.registerExternalBuffer(r,i,s);return n.set(t,[a,r]),a}unregisterBuffers(e){let t=this.sessionExternalDataMapping.get(e);t&&(t.forEach(r=>this.gpuDataManager.unregisterExternalBuffer(r[0])),this.sessionExternalDataMapping.delete(e))}getBuffer(e){let t=this.gpuDataManager.get(e);if(!t)throw new Error(`no GPU data for buffer: ${e}`);return t.buffer}createDownloader(e,t,r){return async()=>{let i=await sa(this,e,t);return Ca(i.buffer,r)}}writeTimestamp(e){this.queryType==="inside-passes"&&this.computePassEncoder.writeTimestamp(this.querySet,e)}setQueryType(){this.queryType="none",(this.env.webgpu.profiling?.mode==="default"||(typeof this.env.trace>"u"?this.env.wasm.trace:this.env.trace))&&(this.device.features.has("chromium-experimental-timestamp-query-inside-passes")?this.queryType="inside-passes":this.device.features.has("timestamp-query")&&(this.queryType="at-passes"),this.queryType!=="none"&&typeof this.querySet>"u"&&(this.querySet=this.device.createQuerySet({type:"timestamp",count:this.maxDispatchNumber*2}),this.queryResolveBuffer=this.device.createBuffer({size:this.maxDispatchNumber*2*8,usage:GPUBufferUsage.COPY_SRC|GPUBufferUsage.QUERY_RESOLVE})))}captureBegin(){be("info","captureBegin"),this.capturedCommandList.get(this.currentSessionId)||this.capturedCommandList.set(this.currentSessionId,[]),this.capturedPendingKernels.get(this.currentSessionId)||this.capturedPendingKernels.set(this.currentSessionId,[]),this.flush(),this.sessionStatus="capturing"}captureEnd(){be("info","captureEnd"),this.flush(),this.sessionStatus="default"}replay(){be("info","replay"),this.sessionStatus="replaying";let e=this.capturedCommandList.get(this.currentSessionId),t=this.capturedPendingKernels.get(this.currentSessionId),r=e.length;this.pendingKernels=[];for(let i=0;i<r;i++){let n=this.getComputePassEncoder(),s=e[i];this.writeTimestamp(this.pendingDispatchNumber*2),n.setPipeline(s.computePipeline),n.setBindGroup(0,s.bindGroup),n.dispatchWorkgroups(...s.dispatchGroup),this.writeTimestamp(this.pendingDispatchNumber*2+1),this.pendingDispatchNumber++,this.queryType!=="none"&&this.pendingKernels.push(t[i]),(this.pendingDispatchNumber>=this.maxDispatchNumber||this.queryType==="at-passes")&&this.endComputePass(),this.pendingDispatchNumber>=this.maxDispatchNumber&&this.flush()}this.flush(),this.sessionStatus="default"}onCreateSession(){this.gpuDataManager.onCreateSession()}onReleaseSession(e){this.unregisterBuffers(e),this.capturedCommandList.has(e)&&this.capturedCommandList.delete(e),this.capturedPendingKernels.has(e)&&this.capturedPendingKernels.delete(e),this.gpuDataManager.onReleaseSession(e)}onRunStart(e){this.currentSessionId=e,this.setQueryType()}}}),om={};br(om,{init:()=>um});Db=q(()=>{"use strict";ae(),Ct(),ue(),Gy(),gi=class lm{constructor(t,r,i,n){this.module=t,this.dataType=r,this.data=i,this.dims=n}getFloat32Array(){if(this.dataType!==1)throw new Error("Invalid data type");let t=R.size(this.dims);return t===0?new Float32Array:new Float32Array(this.module.HEAP8.buffer,this.data,t)}getBigInt64Array(){if(this.dataType!==7)throw new Error("Invalid data type");let t=R.size(this.dims);return t===0?new BigInt64Array:new BigInt64Array(this.module.HEAP8.buffer,this.data,t)}getInt32Array(){if(this.dataType!==6)throw new Error("Invalid data type");let t=R.size(this.dims);return t===0?new Int32Array:new Int32Array(this.module.HEAP8.buffer,this.data,t)}getUint16Array(){if(this.dataType!==10&&this.dataType!==4)throw new Error("Invalid data type");let t=R.size(this.dims);return t===0?new Uint16Array:new Uint16Array(this.module.HEAP8.buffer,this.data,t)}reshape(t){if(R.size(t)!==R.size(this.dims))throw new Error("Invalid new shape");return new lm(this.module,this.dataType,this.data,t)}},Cp=class{constructor(e,t,r){this.module=e,this.backend=t,this.customDataOffset=0,this.customDataSize=0,this.adapterInfo=t.adapterInfo;let i=e.PTR_SIZE,n=r/e.PTR_SIZE,s=i===4?"i32":"i64";this.opKernelContext=Number(e.getValue(i*n++,s));let a=Number(e.getValue(i*n++,s));this.outputCount=Number(e.getValue(i*n++,s)),this.customDataOffset=Number(e.getValue(i*n++,"*")),this.customDataSize=Number(e.getValue(i*n++,s));let u=[];for(let l=0;l<a;l++){let d=Number(e.getValue(i*n++,s)),h=Number(e.getValue(i*n++,"*")),c=Number(e.getValue(i*n++,s)),f=[];for(let b=0;b<c;b++)f.push(Number(e.getValue(i*n++,s)));u.push(new gi(e,d,h,f))}this.inputs=u}get kernelCustomData(){return this.backend.currentKernelCustomData}get customDataBuffer(){return this.module.HEAPU8.subarray(this.customDataOffset,this.customDataOffset+this.customDataSize)}compute(e,t){let r=t?.inputs?.map(a=>typeof a=="number"?this.inputs[a]:a)??this.inputs,i=t?.outputs??[],n=(a,u,l)=>new gi(this.module,u,this.output(a,l),l),s=(a,u)=>{let l=ir(a,u);if(!l)throw new Error(`Unsupported data type: ${a}`);let d=l>0?this.backend.gpuDataManager.create(l).id:0;return new gi(this.module,a,d,u)};return this.backend.run(e,r,i,n,s,this.outputCount)}output(e,t){let r=this.module.stackSave();try{let i=this.module.PTR_SIZE,n=i===4?"i32":"i64",s=this.module.stackAlloc((1+t.length)*i);this.module.setValue(s,t.length,n);for(let a=0;a<t.length;a++)this.module.setValue(s+i*(a+1),t[a],n);return this.module._JsepOutput(this.opKernelContext,e,s)}catch(i){throw new Error(`Failed to generate kernel's output[${e}] with dims [${t}]. If you are running with pre-allocated output, please make sure the output type/dims are correct. Error: ${i}`)}finally{this.module.stackRestore(r)}}},um=async(e,t,r,i)=>{let n=t.jsepInit;if(!n)throw new Error("Failed to initialize JSEP. The WebAssembly module is not built with JSEP support.");if(e==="webgpu"){let s=(Nb(),Ur(am)).WebGpuBackend,a=new s;await a.initialize(r,i),n("webgpu",[a,u=>a.alloc(Number(u)),u=>a.free(u),(u,l,d,h=!1)=>{if(h)be("verbose",()=>`[WebGPU] jsepCopyGpuToGpu: src=${Number(u)}, dst=${Number(l)}, size=${Number(d)}`),a.memcpy(Number(u),Number(l));else{be("verbose",()=>`[WebGPU] jsepCopyCpuToGpu: dataOffset=${Number(u)}, gpuDataId=${Number(l)}, size=${Number(d)}`);let c=t.HEAPU8.subarray(Number(u>>>0),Number(u>>>0)+Number(d));a.upload(Number(l),c)}},async(u,l,d)=>{be("verbose",()=>`[WebGPU] jsepCopyGpuToCpu: gpuDataId=${u}, dataOffset=${l}, size=${d}`),await a.download(Number(u),()=>t.HEAPU8.subarray(Number(l)>>>0,Number(l+d)>>>0))},(u,l,d)=>a.createKernel(u,Number(l),d,t.UTF8ToString(t._JsepGetNodeName(Number(l)))),u=>a.releaseKernel(u),(u,l,d,h)=>{be("verbose",()=>`[WebGPU] jsepRun: sessionHandle=${d}, kernel=${u}, contextDataOffset=${l}`);let c=new Cp(t,a,Number(l));return a.computeKernel(Number(u),c,h)},()=>a.captureBegin(),()=>a.captureEnd(),()=>a.replay()])}else{let s=new mc(r);n("webnn",[s,()=>s.reserveTensorId(),a=>s.releaseTensorId(a),async(a,u,l,d,h)=>s.ensureTensor(a,u,l,d,h),(a,u)=>{s.uploadTensor(a,u)},async(a,u)=>s.downloadTensor(a,u),(a,u)=>s.registerMLContext(a,u),!!r.trace])}}}),dm=q(()=>{"use strict";rt(),Ly(),Wy(),ae(),ur(),Sa(),lc(),Ap=(e,t)=>{Ce()._OrtInit(e,t)!==0&&ve("Can't initialize onnxruntime.")},La=async e=>{Ap(e.wasm.numThreads,vi(e.logLevel))},Wa=async(e,t)=>{Ce().asyncInit?.();let r=e.webgpu.adapter;if(t==="webgpu"){if(typeof navigator>"u"||!navigator.gpu)throw new Error("WebGPU is not supported in current environment");if(r){if(typeof r.limits!="object"||typeof r.features!="object"||typeof r.requestDevice!="function")throw new Error("Invalid GPU adapter set in `env.webgpu.adapter`. It must be a GPUAdapter object.")}else{let i=e.webgpu.powerPreference;if(i!==void 0&&i!=="low-power"&&i!=="high-performance")throw new Error(`Invalid powerPreference setting: "${i}"`);let n=e.webgpu.forceFallbackAdapter;if(n!==void 0&&typeof n!="boolean")throw new Error(`Invalid forceFallbackAdapter setting: "${n}"`);if(r=await navigator.gpu.requestAdapter({powerPreference:i,forceFallbackAdapter:n}),!r)throw new Error('Failed to get GPU adapter. You may need to enable flag "--enable-unsafe-webgpu" if you are using Chrome.')}}if(t==="webnn"&&(typeof navigator>"u"||!navigator.ml))throw new Error("WebNN is not supported in current environment");{let i=(Db(),Ur(om)).init;t==="webgpu"&&await i("webgpu",Ce(),e,r),t==="webnn"&&await i("webnn",Ce(),e)}},Pt=new Map,Op=e=>{let t=Ce(),r=t.stackSave();try{let i=t.PTR_SIZE,n=t.stackAlloc(2*i);t._OrtGetInputOutputCount(e,n,n+i)!==0&&ve("Can't get session input/output count.");let s=i===4?"i32":"i64";return[Number(t.getValue(n,s)),Number(t.getValue(n+i,s))]}finally{t.stackRestore(r)}},ea=(e,t)=>{let r=Ce(),i=r.stackSave(),n=0;try{let s=r.PTR_SIZE,a=r.stackAlloc(2*s);r._OrtGetInputOutputMetadata(e,t,a,a+s)!==0&&ve("Can't get session input/output metadata.");let u=Number(r.getValue(a,"*"));n=Number(r.getValue(a+s,"*"));let l=r.HEAP32[n/4];if(l===0)return[u,0];let d=r.HEAPU32[n/4+1],h=[];for(let c=0;c<d;c++){let f=Number(r.getValue(n+8+c*s,"*"));h.push(f!==0?r.UTF8ToString(f):Number(r.getValue(n+8+(c+d)*s,"*")))}return[u,l,h]}finally{r.stackRestore(i),n!==0&&r._OrtFree(n)}},Ti=e=>{let t=Ce(),r=t._malloc(e.byteLength);if(r===0)throw new Error(`Can't create a session. failed to allocate a buffer of size ${e.byteLength}.`);return t.HEAPU8.set(e,r),[r,e.byteLength]},Va=async(e,t)=>{let r,i,n=Ce();Array.isArray(e)?[r,i]=e:e.buffer===n.HEAPU8.buffer?[r,i]=[e.byteOffset,e.byteLength]:[r,i]=Ti(e);let s=0,a=0,u=0,l=[],d=[],h=[];try{if([a,l]=await uc(t),t?.externalData&&n.mountExternalData){let S=[];for(let T of t.externalData){let C=typeof T=="string"?T:T.path,A=typeof T=="string"?T:T.data;S.push(Ea(A).then(x=>{n.mountExternalData(C,x)}))}await Promise.all(S)}for(let S of t?.executionProviders??[])if((typeof S=="string"?S:S.name)==="webnn"){if(n.shouldTransferToMLTensor=!1,typeof S!="string"){let T=S,C=T?.context,A=T?.gpuDevice,x=T?.deviceType,P=T?.powerPreference;C?n.currentContext=C:A?n.currentContext=await n.webnnCreateMLContext(A):n.currentContext=await n.webnnCreateMLContext({deviceType:x,powerPreference:P})}else n.currentContext=await n.webnnCreateMLContext();break}s=await n._OrtCreateSession(r,i,a),n.webgpuOnCreateSession?.(s),s===0&&ve("Can't create a session."),n.jsepOnCreateSession?.(),n.currentContext&&(n.webnnRegisterMLContext(s,n.currentContext),n.currentContext=void 0,n.shouldTransferToMLTensor=!0);let[c,f]=Op(s),b=!!t?.enableGraphCapture,y=[],_=[],k=[],$=[],w=[];for(let S=0;S<c;S++){let[T,C,A]=ea(s,S);T===0&&ve("Can't get an input name."),d.push(T);let x=n.UTF8ToString(T);y.push(x),k.push(C===0?{name:x,isTensor:!1}:{name:x,isTensor:!0,type:zt(C),shape:A})}for(let S=0;S<f;S++){let[T,C,A]=ea(s,S+c);T===0&&ve("Can't get an output name."),h.push(T);let x=n.UTF8ToString(T);_.push(x),$.push(C===0?{name:x,isTensor:!1}:{name:x,isTensor:!0,type:zt(C),shape:A});{if(b&&t?.preferredOutputLocation===void 0){w.push("gpu-buffer");continue}let P=typeof t?.preferredOutputLocation=="string"?t.preferredOutputLocation:t?.preferredOutputLocation?.[x]??"cpu",V=n.webnnIsGraphOutput;if(P==="cpu"&&V&&V(s,x)){w.push("ml-tensor-cpu-output");continue}if(P!=="cpu"&&P!=="cpu-pinned"&&P!=="gpu-buffer"&&P!=="ml-tensor")throw new Error(`Not supported preferred output location: ${P}.`);if(b&&P!=="gpu-buffer")throw new Error(`Not supported preferred output location: ${P}. Only 'gpu-buffer' location is supported when enableGraphCapture is true.`);w.push(P)}}let I=null;return w.some(S=>S==="gpu-buffer"||S==="ml-tensor"||S==="ml-tensor-cpu-output")&&(u=n._OrtCreateBinding(s),u===0&&ve("Can't create IO binding."),I={handle:u,outputPreferredLocations:w,outputPreferredLocationsEncoded:w.map(S=>S==="ml-tensor-cpu-output"?"ml-tensor":S).map(S=>aa(S))}),Pt.set(s,[s,d,h,I,b,!1]),[s,y,_,k,$]}catch(c){throw d.forEach(f=>n._OrtFree(f)),h.forEach(f=>n._OrtFree(f)),u!==0&&n._OrtReleaseBinding(u)!==0&&ve("Can't release IO binding."),s!==0&&n._OrtReleaseSession(s)!==0&&ve("Can't release session."),c}finally{n._free(r),a!==0&&n._OrtReleaseSessionOptions(a)!==0&&ve("Can't release session options."),l.forEach(c=>n._free(c)),n.unmountExternalData?.()}},Ga=e=>{let t=Ce(),r=Pt.get(e);if(!r)throw new Error(`cannot release session. invalid session id: ${e}`);let[i,n,s,a,u]=r;a&&(u&&t._OrtClearBoundOutputs(a.handle)!==0&&ve("Can't clear bound outputs."),t._OrtReleaseBinding(a.handle)!==0&&ve("Can't release IO binding.")),t.jsepOnReleaseSession?.(e),t.webnnOnReleaseSession?.(e),t.webgpuOnReleaseSession?.(e),n.forEach(l=>t._OrtFree(l)),s.forEach(l=>t._OrtFree(l)),t._OrtReleaseSession(i)!==0&&ve("Can't release session."),Pt.delete(e)},ta=async(e,t,r,i,n,s,a=!1)=>{if(!e){t.push(0);return}let u=Ce(),l=u.PTR_SIZE,d=e[0],h=e[1],c=e[3],f=c,b,y;if(d==="string"&&(c==="gpu-buffer"||c==="ml-tensor"))throw new Error("String tensor is not supported on GPU.");if(a&&c!=="gpu-buffer")throw new Error(`External buffer must be provided for input/output index ${s} when enableGraphCapture is true.`);if(c==="gpu-buffer"){let $=e[2].gpuBuffer;y=ir(rr(d),h);{let w=u.jsepRegisterBuffer;if(!w)throw new Error('Tensor location "gpu-buffer" is not supported without using WebGPU.');b=w(i,s,$,y)}}else if(c==="ml-tensor"){let $=e[2].mlTensor;y=ir(rr(d),h);let w=u.webnnRegisterMLTensor;if(!w)throw new Error('Tensor location "ml-tensor" is not supported without using WebNN.');b=w(i,$,rr(d),h)}else{let $=e[2];if(Array.isArray($)){y=l*$.length,b=u._malloc(y),r.push(b);for(let w=0;w<$.length;w++){if(typeof $[w]!="string")throw new TypeError(`tensor data at index ${w} is not a string`);u.setValue(b+w*l,ct($[w],r),"*")}}else{let w=u.webnnIsGraphInput,I=u.webnnIsGraphOutput;if(d!=="string"&&w&&I){let S=u.UTF8ToString(n);if(w(i,S)||I(i,S)){let T=rr(d);y=ir(T,h),f="ml-tensor";let C=u.webnnCreateTemporaryTensor,A=u.webnnUploadTensor;if(!C||!A)throw new Error('Tensor location "ml-tensor" is not supported without using WebNN.');let x=await C(i,T,h);A(x,new Uint8Array($.buffer,$.byteOffset,$.byteLength)),b=x}else y=$.byteLength,b=u._malloc(y),r.push(b),u.HEAPU8.set(new Uint8Array($.buffer,$.byteOffset,y),b)}else y=$.byteLength,b=u._malloc(y),r.push(b),u.HEAPU8.set(new Uint8Array($.buffer,$.byteOffset,y),b)}}let _=u.stackSave(),k=u.stackAlloc(4*h.length);try{h.forEach((w,I)=>u.setValue(k+I*l,w,l===4?"i32":"i64"));let $=u._OrtCreateTensor(rr(d),b,y,k,h.length,aa(f));$===0&&ve(`Can't create tensor for input/output. session=${i}, index=${s}.`),t.push($)}finally{u.stackRestore(_)}},Ha=async(e,t,r,i,n,s)=>{let a=Ce(),u=a.PTR_SIZE,l=Pt.get(e);if(!l)throw new Error(`cannot run inference. invalid session id: ${e}`);let d=l[0],h=l[1],c=l[2],f=l[3],b=l[4],y=l[5],_=t.length,k=i.length,$=0,w=[],I=[],S=[],T=[],C=[],A=a.stackSave(),x=a.stackAlloc(_*u),P=a.stackAlloc(_*u),V=a.stackAlloc(k*u),K=a.stackAlloc(k*u);try{[$,w]=oc(s),Lt("wasm prepareInputOutputTensor");for(let O=0;O<_;O++)await ta(r[O],I,T,e,h[t[O]],t[O],b);for(let O=0;O<k;O++)await ta(n[O],S,T,e,c[i[O]],_+i[O],b);Wt("wasm prepareInputOutputTensor");for(let O=0;O<_;O++)a.setValue(x+O*u,I[O],"*"),a.setValue(P+O*u,h[t[O]],"*");for(let O=0;O<k;O++)a.setValue(V+O*u,S[O],"*"),a.setValue(K+O*u,c[i[O]],"*");if(f&&!y){let{handle:O,outputPreferredLocations:L,outputPreferredLocationsEncoded:ne}=f;if(h.length!==_)throw new Error(`input count from feeds (${_}) is expected to be always equal to model's input count (${h.length}).`);Lt("wasm bindInputsOutputs");for(let re=0;re<_;re++){let X=t[re];await a._OrtBindInput(O,h[X],I[re])!==0&&ve(`Can't bind input[${re}] for session=${e}.`)}for(let re=0;re<k;re++){let X=i[re];n[re]?.[3]?(C.push(S[re]),a._OrtBindOutput(O,c[X],S[re],0)!==0&&ve(`Can't bind pre-allocated output[${re}] for session=${e}.`)):a._OrtBindOutput(O,c[X],0,ne[X])!==0&&ve(`Can't bind output[${re}] to ${L[re]} for session=${e}.`)}Wt("wasm bindInputsOutputs"),Pt.set(e,[d,h,c,f,b,!0])}a.jsepOnRunStart?.(d),a.webnnOnRunStart?.(d);let H;f?H=await a._OrtRunWithBinding(d,f.handle,k,V,$):H=await a._OrtRun(d,P,x,_,K,k,V,$),H!==0&&ve("failed to call OrtRun().");let j=[],de=[];Lt("wasm ProcessOutputTensor");for(let O=0;O<k;O++){let L=Number(a.getValue(V+O*u,"*"));if(L===S[O]||C.includes(S[O])){j.push(n[O]),L!==S[O]&&a._OrtReleaseTensor(L)!==0&&ve("Can't release tensor.");continue}let ne=a.stackSave(),re=a.stackAlloc(4*u),X=!1,pe,U=0;try{a._OrtGetTensorData(L,re,re+u,re+2*u,re+3*u)!==0&&ve(`Can't access output tensor data on index ${O}.`);let ie=u===4?"i32":"i64",J=Number(a.getValue(re,ie));U=a.getValue(re+u,"*");let Y=a.getValue(re+u*2,"*"),xe=Number(a.getValue(re+u*3,ie)),Pe=[];for(let ge=0;ge<xe;ge++)Pe.push(Number(a.getValue(Y+ge*u,ie)));a._OrtFree(Y)!==0&&ve("Can't free memory for tensor dims.");let Be=Pe.reduce((ge,Ie)=>ge*Ie,1);pe=zt(J);let Ue=f?.outputPreferredLocations[i[O]];if(pe==="string"){if(Ue==="gpu-buffer"||Ue==="ml-tensor")throw new Error("String tensor is not supported on GPU.");let ge=[];for(let Ie=0;Ie<Be;Ie++){let Ne=a.getValue(U+Ie*u,"*"),it=a.getValue(U+(Ie+1)*u,"*"),gt=Ie===Be-1?void 0:it-Ne;ge.push(a.UTF8ToString(Ne,gt))}j.push([pe,Pe,ge,"cpu"])}else if(Ue==="gpu-buffer"&&Be>0){let ge=a.jsepGetBuffer;if(!ge)throw new Error('preferredLocation "gpu-buffer" is not supported without using WebGPU.');let Ie=ge(U),Ne=ir(J,Be);if(Ne===void 0||!Ia(pe))throw new Error(`Unsupported data type: ${pe}`);X=!0,j.push([pe,Pe,{gpuBuffer:Ie,download:a.jsepCreateDownloader(Ie,Ne,pe),dispose:()=>{a._OrtReleaseTensor(L)!==0&&ve("Can't release tensor.")}},"gpu-buffer"])}else if(Ue==="ml-tensor"&&Be>0){let ge=a.webnnEnsureTensor,Ie=a.webnnIsGraphInputOutputTypeSupported;if(!ge||!Ie)throw new Error('preferredLocation "ml-tensor" is not supported without using WebNN.');if(ir(J,Be)===void 0||!Ta(pe))throw new Error(`Unsupported data type: ${pe}`);if(!Ie(e,pe,!1))throw new Error(`preferredLocation "ml-tensor" for ${pe} output is not supported by current WebNN Context.`);let Ne=await ge(e,U,J,Pe,!1);X=!0,j.push([pe,Pe,{mlTensor:Ne,download:a.webnnCreateMLTensorDownloader(U,pe),dispose:()=>{a.webnnReleaseTensorId(U),a._OrtReleaseTensor(L)}},"ml-tensor"])}else if(Ue==="ml-tensor-cpu-output"&&Be>0){let ge=a.webnnCreateMLTensorDownloader(U,pe)(),Ie=j.length;X=!0,de.push((async()=>{let Ne=[Ie,await ge];return a.webnnReleaseTensorId(U),a._OrtReleaseTensor(L),Ne})()),j.push([pe,Pe,[],"cpu"])}else{let ge=Ei(pe),Ie=new ge(Be);new Uint8Array(Ie.buffer,Ie.byteOffset,Ie.byteLength).set(a.HEAPU8.subarray(U,U+Ie.byteLength)),j.push([pe,Pe,Ie,"cpu"])}}finally{a.stackRestore(ne),pe==="string"&&U&&a._free(U),X||a._OrtReleaseTensor(L)}}f&&!b&&(a._OrtClearBoundOutputs(f.handle)!==0&&ve("Can't clear bound outputs."),Pt.set(e,[d,h,c,f,b,!1]));for(let[O,L]of await Promise.all(de))j[O][2]=L;return Wt("wasm ProcessOutputTensor"),j}finally{a.webnnOnRunEnd?.(d),a.stackRestore(A),I.forEach(H=>a._OrtReleaseTensor(H)),S.forEach(H=>a._OrtReleaseTensor(H)),T.forEach(H=>a._free(H)),$!==0&&a._OrtReleaseRunOptions($),w.forEach(H=>a._free(H))}},Fa=e=>{let t=Ce(),r=Pt.get(e);if(!r)throw new Error("invalid session id");let i=r[0],n=t._OrtEndProfiling(i);n===0&&ve("Can't get an profile file name."),t._OrtFree(n)},ja=e=>{let t=[];for(let r of e){let i=r[2];!Array.isArray(i)&&"buffer"in i&&t.push(i.buffer)}return t}}),bm=q(()=>{"use strict";rt(),dm(),ur(),xa(),Ut=()=>!!Oe.wasm.proxy&&typeof document<"u",fr=!1,Br=!1,Mr=!1,bi=new Map,Jt=(e,t)=>{let r=bi.get(e);r?r.push(t):bi.set(e,[t])},er=()=>{if(fr||!Br||Mr||!et)throw new Error("worker not ready")},Bp=e=>{switch(e.data.type){case"init-wasm":fr=!1,e.data.err?(Mr=!0,ra[1](e.data.err)):(Br=!0,ra[0]()),yi&&(URL.revokeObjectURL(yi),yi=void 0);break;case"init-ep":case"copy-from":case"create":case"release":case"run":case"end-profiling":{let t=bi.get(e.data.type);e.data.err?t.shift()[1](e.data.err):t.shift()[0](e.data.out);break}default:}},pm=async()=>{if(!Br){if(fr)throw new Error("multiple calls to 'initWasm()' detected.");if(Mr)throw new Error("previous call to 'initWasm()' failed.");if(fr=!0,Ut())return new Promise((e,t)=>{et?.terminate(),ac().then(([r,i])=>{try{et=i,et.onerror=s=>t(s),et.onmessage=Bp,ra=[e,t];let n={type:"init-wasm",in:Oe};!n.in.wasm.wasmPaths&&(r||na)&&(n.in.wasm.wasmPaths={wasm:new URL("ort-wasm-simd-threaded.jsep.wasm",ht.url).href}),et.postMessage(n),yi=r}catch(n){t(n)}},t)});try{await ka(Oe.wasm),await La(Oe),Br=!0}catch(e){throw Mr=!0,e}finally{fr=!1}}},cm=async e=>{if(Ut())return er(),new Promise((t,r)=>{Jt("init-ep",[t,r]);let i={type:"init-ep",in:{epName:e,env:Oe}};et.postMessage(i)});await Wa(Oe,e)},hm=async e=>Ut()?(er(),new Promise((t,r)=>{Jt("copy-from",[t,r]);let i={type:"copy-from",in:{buffer:e}};et.postMessage(i,[e.buffer])})):Ti(e),fm=async(e,t)=>{if(Ut()){if(t?.preferredOutputLocation)throw new Error('session option "preferredOutputLocation" is not supported for proxy.');return er(),new Promise((r,i)=>{Jt("create",[r,i]);let n={type:"create",in:{model:e,options:{...t}}},s=[];e instanceof Uint8Array&&s.push(e.buffer),et.postMessage(n,s)})}else return Va(e,t)},mm=async e=>{if(Ut())return er(),new Promise((t,r)=>{Jt("release",[t,r]);let i={type:"release",in:e};et.postMessage(i)});Ga(e)},gm=async(e,t,r,i,n,s)=>{if(Ut()){if(r.some(a=>a[3]!=="cpu"))throw new Error("input tensor on GPU is not supported for proxy.");if(n.some(a=>a))throw new Error("pre-allocated output tensor is not supported for proxy.");return er(),new Promise((a,u)=>{Jt("run",[a,u]);let l=r,d={type:"run",in:{sessionId:e,inputIndices:t,inputs:l,outputIndices:i,options:s}};et.postMessage(d,ja(l))})}else return Ha(e,t,r,i,n,s)},ym=async e=>{if(Ut())return er(),new Promise((t,r)=>{Jt("end-profiling",[t,r]);let i={type:"end-profiling",in:e};et.postMessage(i)});Fa(e)}}),Pb=q(()=>{"use strict";rt(),bm(),ae(),va(),lc(),ia=(e,t)=>{switch(e.location){case"cpu":return[e.type,e.dims,e.data,"cpu"];case"gpu-buffer":return[e.type,e.dims,{gpuBuffer:e.gpuBuffer},"gpu-buffer"];case"ml-tensor":return[e.type,e.dims,{mlTensor:e.mlTensor},"ml-tensor"];default:throw new Error(`invalid data location: ${e.location} for ${t()}`)}},Mp=e=>{switch(e[3]){case"cpu":return new ft(e[0],e[2],e[1]);case"gpu-buffer":{let t=e[0];if(!Ia(t))throw new Error(`not supported data type: ${t} for deserializing GPU tensor`);let{gpuBuffer:r,download:i,dispose:n}=e[2];return ft.fromGpuBuffer(r,{dataType:t,dims:e[1],download:i,dispose:n})}case"ml-tensor":{let t=e[0];if(!Ta(t))throw new Error(`not supported data type: ${t} for deserializing MLTensor tensor`);let{mlTensor:r,download:i,dispose:n}=e[2];return ft.fromMLTensor(r,{dataType:t,dims:e[1],download:i,dispose:n})}default:throw new Error(`invalid data location: ${e[3]}`)}},_m=class{async fetchModelAndCopyToWasmMemory(e){return hm(await Ea(e))}async loadModel(e,t){mt();let r;typeof e=="string"?r=await this.fetchModelAndCopyToWasmMemory(e):r=e,[this.sessionId,this.inputNames,this.outputNames,this.inputMetadata,this.outputMetadata]=await fm(r,t),tt()}async dispose(){return mm(this.sessionId)}async run(e,t,r){mt();let i=[],n=[];Object.entries(e).forEach(c=>{let f=c[0],b=c[1],y=this.inputNames.indexOf(f);if(y===-1)throw new Error(`invalid input '${f}'`);i.push(b),n.push(y)});let s=[],a=[];Object.entries(t).forEach(c=>{let f=c[0],b=c[1],y=this.outputNames.indexOf(f);if(y===-1)throw new Error(`invalid output '${f}'`);s.push(b),a.push(y)});let u=i.map((c,f)=>ia(c,()=>`input "${this.inputNames[n[f]]}"`)),l=s.map((c,f)=>c?ia(c,()=>`output "${this.outputNames[a[f]]}"`):null),d=await gm(this.sessionId,n,u,a,l,r),h={};for(let c=0;c<d.length;c++)h[this.outputNames[a[c]]]=s[c]??Mp(d[c]);return tt(),h}startProfiling(){}endProfiling(){ym(this.sessionId)}}}),wm={};br(wm,{OnnxruntimeWebAssemblyBackend:()=>ba,initializeFlags:()=>ya,wasmBackend:()=>$m});Ub=q(()=>{"use strict";rt(),bm(),Pb(),ya=()=>{(typeof Oe.wasm.initTimeout!="number"||Oe.wasm.initTimeout<0)&&(Oe.wasm.initTimeout=0);let e=Oe.wasm.simd;if(typeof e!="boolean"&&e!==void 0&&e!=="fixed"&&e!=="relaxed"&&(console.warn(`Property "env.wasm.simd" is set to unknown value "${e}". Reset it to \`false\` and ignore SIMD feature checking.`),Oe.wasm.simd=!1),typeof Oe.wasm.proxy!="boolean"&&(Oe.wasm.proxy=!1),typeof Oe.wasm.trace!="boolean"&&(Oe.wasm.trace=!1),typeof Oe.wasm.numThreads!="number"||!Number.isInteger(Oe.wasm.numThreads)||Oe.wasm.numThreads<=0)if(typeof self<"u"&&!self.crossOriginIsolated)Oe.wasm.numThreads=1;else{let t=typeof navigator>"u"?ky("node:os").cpus().length:navigator.hardwareConcurrency;Oe.wasm.numThreads=Math.min(4,Math.ceil((t||1)/2))}},ba=class{async init(e){ya(),await pm(),await cm(e)}async createInferenceSessionHandler(e,t){let r=new _m;return await r.loadModel(e,t),r}},$m=new ba});rt();rt();rt();qb="1.30.0",Lb=Jp;{let e=(Ub(),Ur(wm)).wasmBackend;nr("webgpu",e,5),nr("webnn",e,5),nr("cpu",e,10),nr("wasm",e,10)}Object.defineProperty(Oe.versions,"web",{value:qb,enumerable:!0});});var Wb=O0(()=>{Ko();vm();typeof globalThis.SharedArrayBuffer>"u"&&(globalThis.SharedArrayBuffer=ArrayBuffer);window.NexOCR={init:Ho,ort:Ka}});Wb();})();
/*! Bundled license information:

onnxruntime-web/dist/ort.bundle.min.mjs:
  (*!
   * ONNX Runtime Web v1.30.0
   * Copyright (c) Microsoft Corporation. All rights reserved.
   * Licensed under the MIT License.
   *)
  (**
   * @license
   * Copyright 2021 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   *)
  (**
   * @license
   * Copyright 2020 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   *)
  (**
   * @license
   * Copyright 2019 Google LLC. All Rights Reserved.
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   * http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   * =============================================================================
   *)
*/
