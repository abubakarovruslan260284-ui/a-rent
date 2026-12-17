(function(){
'use strict';
var CFG=window.BH_CFG||{url:'',key:''};
var M_SH=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
var M_GEN=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
var M_FULL=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
/* месяц — индекс от августа 2025 (0); январь 2025 = −7 */
function mY(i){return 2025+Math.floor((7+i)/12)}
function mM(i){return ((7+i)%12+12)%12}
function mName(i){return M_FULL[mM(i)]+' '+mY(i)}
function mLow(i){return M_FULL[mM(i)].toLowerCase()}
function mShort(i){return M_SH[mM(i)]}
function mKey(i){return mY(i)+'-'+('0'+(mM(i)+1)).slice(-2)}
function mDays(i){return new Date(mY(i),mM(i)+1,0).getDate()}
function idxOf(ds){var p=String(ds).split('-');return (parseInt(p[0],10)-2025)*12+(parseInt(p[1],10)-1)-7}
function dLong(ds){var p=String(ds).split('-');return parseInt(p[2],10)+' '+M_GEN[parseInt(p[1],10)-1]+' '+p[0]}
var NOW=new Date(), LED0=11, MINM=-7, CUR=Math.max(0,(NOW.getFullYear()-2025)*12+NOW.getMonth()-7);
var FL=['4','3','2','1','-1'];
var HX=1.5,HY=27.5,HW=235,HH=124, SX0=1.5,SY0=1.5,SX1=236.5,SY1=151.5;
var T=[], ZL=[];
var CATS=[
 {k:'staff',n:'Персонал',h:'управляющий, охрана, техничка'},
 {k:'upkeep',n:'Содержание здания',h:'уборка, расходники, вывоз мусора'},
 {k:'repair',n:'Ремонт и переделки',h:'кровля, перегородки, сантехника'},
 {k:'cosmetic',n:'Косметика',h:'покраска, мелкая отделка'},
 {k:'service',n:'Обслуживание узлов',h:'лифт, котельная, щитовая'},
 {k:'util',n:'Связь и коммунальные',h:'интернет, доля за пустующие'},
 {k:'other',n:'Прочее',h:''}
];
var S={view:'zdanie',floor:null,sel:null,edit:false,night:false,vsel:null,esel:null,user:null,phone:null,token:null,ready:false,loadErr:false,unlock:0,
 tf:'all',tm:CUR,em:CUR,rw:CUR,etab:'exp',ecat:'all',rp:6,reportEnd:CUR,seq:100,calc:null,form:null,sheetT:null,utils:[],expenses:[],notes:[],gen:{}};
function rectPts(x,y,w,h){return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]}
function snapshot(){return {v:2,T:T,ZL:ZL,utils:S.utils,expenses:S.expenses,notes:S.notes,gen:S.gen,seq:S.seq}}
function applyData(d){
  T=d.T||[];ZL=d.ZL||[];S.utils=d.utils||[];S.expenses=d.expenses||[];S.notes=d.notes||[];S.gen=d.gen||{};S.seq=d.seq||100;
  T.forEach(function(t){ if(!t.led) t.led={}; if(t.start==null) t.start=LED0; if(t.prev==null) t.prev=0; });
}
/* начисления: с месяца начала договора по текущий (или по месяц выезда); повторяющиеся расходы — 1-го числа */
function ensureMonths(){
  T.forEach(function(t){
    var e=t.end==null?CUR:Math.min(CUR,t.end), i;
    for(i=t.start;i<=e;i++) if(!t.led[i]) t.led[i]={due:t.rent,paid:0};
  });
  for(var i=LED0+1;i<=CUR;i++) if(!S.gen[i]){
    S.expenses.filter(function(e){return e.m===i-1&&e.rec}).forEach(function(e){S.expenses.push({id:'e'+(++S.seq),m:i,d:mKey(i)+'-01',cat:e.cat,what:e.what,sum:e.sum,rec:true})});
    S.gen[i]=1;
  }
}

/* helpers */
function fmt(n){return Math.round(n).toLocaleString('ru-RU')}
function rub(n){return fmt(n)+' ₽'}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function num(v){var n=parseFloat(String(v).replace(/\s/g,'').replace(',','.'));return isFinite(n)?n:0}
function $(id){return document.getElementById(id)}
function tById(id){for(var i=0;i<T.length;i++)if(T[i].id===id)return T[i];return null}
function catName(k){for(var i=0;i<CATS.length;i++)if(CATS[i].k===k)return CATS[i].n;return 'Прочее'}
function flName(f){return f==='-1'?'Цоколь':f+' этаж'}
function flNum(f){return f.replace('-','−')}
function act(t){return t.end==null}
function rec(t,i){return (t.led&&t.led[i])||null}
function rentDue(t,i){var r=rec(t,i==null?CUR:i);return r?Math.max(0,r.due-r.paid):0}
function ledDebt(t,upto){var s=0,k;for(k in t.led){if(upto==null||+k<=upto)s+=Math.max(0,t.led[k].due-t.led[k].paid)}return s}
function rentDebt(t){return t.prev+ledDebt(t)}
function utilDue(t){var s=0;S.utils.forEach(function(u){u.rows.forEach(function(r){if(r.t===t.id&&!r.paid)s+=r.sum})});return s}
function debt(t){return rentDebt(t)+utilDue(t)}
function monthsDue(t){var n=0,k;for(k in t.led)if(t.led[k].due>t.led[k].paid)n++;return n}
function minT(){var m=0;T.forEach(function(t){if(t.start<m)m=t.start});return m}
function minAll(){var m=minT();S.expenses.forEach(function(e){if(e.m<m)m=e.m});return m}
function tfl(t){var z=ZL.filter(function(x){return x.t===t.id})[0];return z?z.f:null}
function plural(n,a,b,c){var m=n%100,k=n%10;if(m>10&&m<20)return c;if(k===1)return a;if(k>1&&k<5)return b;return c}
function dShort(d){var p=d.split('-');return parseInt(p[2],10)+' '+['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'][parseInt(p[1],10)-1]}
function exTag(){return ''}
function ptsStr(z){return z.pts.map(function(p){return p[0]+','+p[1]}).join(' ')}
function bb(z){var o={x0:1e9,y0:1e9,x1:-1e9,y1:-1e9};z.pts.forEach(function(p){o.x0=Math.min(o.x0,p[0]);o.x1=Math.max(o.x1,p[0]);o.y0=Math.min(o.y0,p[1]);o.y1=Math.max(o.y1,p[1])});return o}
function polyA(p){var a=0,n=p.length;for(var i=0;i<n;i++){var q=p[(i+1)%n];a+=p[i][0]*q[1]-q[0]*p[i][1]}return a/2}
function cen(z){var p=z.pts,n=p.length,a=polyA(p),cx=0,cy=0,i,q,c;
  if(Math.abs(a)<1){var b=bb(z);return [(b.x0+b.x1)/2,(b.y0+b.y1)/2]}
  for(i=0;i<n;i++){q=p[(i+1)%n];c=p[i][0]*q[1]-q[0]*p[i][1];cx+=(p[i][0]+q[0])*c;cy+=(p[i][1]+q[1])*c}
  return [cx/(6*a),cy/(6*a)]}
function zById(id){for(var i=0;i<ZL.length;i++)if(ZL[i].id===id)return ZL[i];return null}
function zonesOf(f){return ZL.filter(function(z){return z.f===f}).sort(function(a,b){var p=bb(a),q=bb(b);return p.x0-q.x0||p.y0-q.y0})}
function geom(z){return Math.round(Math.abs(polyA(z.pts))/100)}
function zArea(z){
  if(z.a!=null) return z.a;
  var t=z.t?tById(z.t):null;
  if(t&&ZL.filter(function(x){return x.t===z.t}).length===1) return t.a;
  return geom(z);
}
function zi(z){var t=z.t?tById(z.t):null; return {id:z.id,vac:!t,n:t?t.n:'Свободно',a:zArea(z),st:!t?'vac':isLimited()?(limitedDue(t)?'debt':'ok'):rentDebt(t)>0?'debt':'ok',t:t}}
function vacArea(){var v=0;ZL.forEach(function(z){if(!z.t||!tById(z.t))v+=zArea(z)});return v}
function live(i){
  i=i==null?CUR:i; var r={plan:0,got:0,dRent:0,dUtil:0,leased:0};
  T.forEach(function(t){var c=rec(t,i); if(c){r.plan+=c.due;r.got+=c.paid} r.dRent+=rentDebt(t); r.dUtil+=utilDue(t); if(act(t)) r.leased+=t.a});
  r.vac=vacArea(); r.total=(r.leased+r.vac)||1; r.pct=r.plan?Math.min(100,Math.round(r.got/r.plan*100)):0; return r;
}
function planM(i){var s=0;T.forEach(function(t){var c=rec(t,i);if(c)s+=c.due});return s}
function factM(i){var s=0;T.forEach(function(t){var c=rec(t,i);if(c)s+=c.paid});return s}
function debtM(i){
  var s=0; T.forEach(function(t){s+=t.prev+ledDebt(t,i)});
  S.utils.forEach(function(u){if(u.m<=i)u.rows.forEach(function(x){if(!x.paid)s+=x.sum})}); return s;
}
function expM(i){var s=0;S.expenses.forEach(function(e){if(e.m===i)s+=e.sum});return s}
var CHEV='<svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var TOUCH=!!(window.matchMedia&&window.matchMedia('(hover: none)').matches);
function mStep(a,m,lo,hi){return '<div class="mstep"><button class="arr" data-act="'+a+'" data-id="-1" aria-label="Предыдущий месяц"'+(m<=lo?' disabled':'')+'>‹</button><b>'+mName(m)+'</b><button class="arr" data-act="'+a+'" data-id="1" aria-label="Следующий месяц"'+(m>=hi?' disabled':'')+'>›</button></div>'}
function unlocked(){return isManager()}

/* ================= ЗДАНИЕ ================= */
var W3=238,D3=153,ZOFF=-72;
var LV=[{f:'-1',z:-26,h:26},{f:'1',z:0,h:46},{f:'2',z:46,h:34},{f:'3',z:80,h:34},{f:'4',z:114,h:34}];
var B={rz:-36,k:1,tx:58,raf:0,dive:false,drag:null,skip:0,tapF:null,lp:null,touchT:0};
function capDef(){return TOUCH?'Коснитесь этажа · второе касание — войти':'Поверните здание · нажмите на этаж'}
function lvIdx(f){for(var i=0;i<LV.length;i++)if(LV[i].f===f)return i;return -1}
function floorState(f){
  var o={a:0,vac:0,debt:0,names:[]};
  zonesOf(f).forEach(function(z){var i=zi(z); if(i.vac){o.vac+=i.a}else{o.a+=i.a; if(o.names.indexOf(i.n)<0){o.names.push(i.n);o.debt+=isLimited()?(limitedDue(i.t)?1:0):debt(i.t)}}});
  return o;
}
function ribs(f,style){
  var zs=zonesOf(f), h='<div class="rib" style="'+style+'">';
  if(!zs.length) h+='<i class="g-vac" style="flex:1"></i>';
  zs.forEach(function(z){var i=zi(z);h+='<i class="g-'+i.st+'" style="flex:'+Math.max(1,i.a)+' 1 0"></i>'});
  return h+'</div>';
}
function glass(style){return '<div class="rib" style="'+style+'"><i class="g-n" style="flex:1"></i></div>'}
/* остекление — по фотографиям: главный фасад и левый бок со стеклом, правый бок глухой (два окна на 4 этаже), тыл глухой */
function frontInner(f){
  if(f==='1') return ribs(f,'left:1.3%;width:97.4%;top:24%;height:74%');
  if(f==='-1') return ribs(f,'left:1.3%;width:97.4%;top:18%;height:64%');
  return ribs(f,'left:1.3%;width:'+(f==='4'?97.4:75.4)+'%;top:15%;height:62%');
}
function sideInner(side,f){
  if(f==='-1') return '';
  if(side==='r') return f==='4'?glass('left:8%;width:33%;top:15%;height:50%')+glass('left:46%;width:33%;top:15%;height:50%'):'';
  if(f==='1') return glass('left:36%;width:62%;top:24%;height:74%');
  return glass('left:26%;width:72%;top:15%;height:62%')+(f==='2'?'':glass('left:7%;width:7.5%;top:20%;height:42%'));
}
function wall(side,h,inner,cls){
  var L=(side==='f'||side==='b')?W3:D3, p={f:[0,D3,0],l:[0,0,90],b:[W3,0,180],r:[W3,D3,-90]}[side];
  return '<div class="wr" style="left:'+p[0]+'px;top:'+p[1]+'px;transform:rotateZ('+p[2]+'deg)"><div class="face s-'+side+(cls?' '+cls:'')+'" style="width:'+L+'px;height:'+h+'px;top:'+(-h)+'px">'+inner+'</div></div>';
}
function box(x,y,w,d,h,z,cls){
  var f=function(px,py,rot,L){return '<div class="wr" style="left:'+px+'px;top:'+py+'px;transform:rotateZ('+rot+'deg)"><div class="cf" style="width:'+L+'px;height:'+h+'px;top:'+(-h)+'px"></div></div>'};
  return '<div class="bx '+cls+'" style="left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+d+'px;transform:translateZ('+z+'px)">'+f(0,d,0,w)+f(0,0,90,d)+f(w,0,180,w)+f(w,d,-90,d)+'<div class="ct" style="transform:translateZ('+h+'px)"></div></div>';
}
function siteSvg(){
  var s='<svg class="site" id="site" viewBox="0 0 420 330" style="transform:translateZ('+(ZOFF-0.6)+'px)" aria-hidden="true"><defs><linearGradient id="gSpill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--lit-2)" stop-opacity=".55"/><stop offset="1" style="stop-color:var(--lit-2)" stop-opacity="0"/></linearGradient></defs>';
  s+='<path class="m-ground" fill-rule="evenodd" d="M0 0H420V330H0ZM62 58V272H332V58Z"/><rect class="m-lawn" x="342" y="44" width="62" height="196" rx="12"/><rect class="m-lawn" x="74" y="12" width="250" height="38" rx="12"/>';
  s+='<rect class="m-road" x="0" y="278" width="420" height="52"/><rect class="m-road" x="0" y="0" width="50" height="330"/><path class="m-dash" d="M62 304H420M25 0V268"/>';
  s+='<rect class="m-walk" x="62" y="58" width="270" height="214" rx="7"/><rect class="m-park" x="96" y="232" width="228" height="40" rx="3"/><path class="m-bay" d="';
  for(var x=112;x<324;x+=16) s+='M'+x+' 232v40';
  s+='"/><rect class="m-shadow" x="99" y="80" width="246" height="158" rx="4"/><rect class="m-spill" x="91" y="223" width="238" height="30" fill="url(#gSpill)"/>';
  return s+'</svg>';
}
function b3d(){
  var h='<div class="scene" id="scene"><div class="tilt" id="tilt"><div class="spin" id="spin"><div class="bbox">'+siteSvg();
  [0,1,3,6,8,11].forEach(function(b,i){
    var x=5+16*b+3.7, c='car c'+(i%4);
    h+=box(x,173,8.6,17,4.2,ZOFF,c)+box(x+0.8,178,7,8,3,ZOFF+4.2,c+' cab');
  });
  [[279,-12],[279,40],[279,92],[279,144],[20,-40],[110,-40],[196,-40]].forEach(function(t){
    h+=box(t[0]+3.7,t[1]+3.7,1.6,1.6,5,ZOFF,'trunk')+box(t[0],t[1],9,9,9,ZOFF+5,'tree');
  });
  LV.forEach(function(l){
    var u=l.f==='-1'?'under':'', o=floorState(l.f);
    h+='<div class="f3" id="f3_'+l.f+'" tabindex="0" role="button" data-act="floor" data-id="'+l.f+'" aria-label="'+esc(flName(l.f)+': '+(o.names.join(', ')||'свободно'))+'" style="transform:translateZ('+(l.z+ZOFF)+'px)">'+
       wall('f',l.h,frontInner(l.f),u)+wall('l',l.h,sideInner('l',l.f),u)+wall('b',l.h,'',u)+wall('r',l.h,sideInner('r',l.f),u)+'<div class="top'+(u?' under':'')+'" style="transform:translateZ('+l.h+'px)"></div></div>';
  });
  var wm='<div class="wmk3"><span>BAHAMBERG</span></div>', wms='<div class="wmk3"><span><i class="emb sm"></i>BAHAMBERG</span></div>';
  h+='<div class="par" id="par" style="transform:translateZ('+(148+ZOFF)+'px)">'+wall('f',17,wm,'cap')+wall('l',17,wms,'cap')+wall('b',17,'','cap')+wall('r',17,wms,'cap')+'<div class="top roof" style="transform:translateZ(17px)"></div></div>';
  return h+'</div></div></div></div>';
}
function fitB(){
  var sc=$('scene'); if(!sc||B.dive) return;
  var k=Math.max(.7,Math.min(sc.clientWidth/372,1.75)); B.k=k;
  sc.style.height=Math.round(372*k)+'px';
  $('tilt').style.transform='scale3d('+k+','+k+','+k+') rotateX('+B.tx.toFixed(1)+'deg)';
  $('spin').style.transform='rotateZ('+B.rz+'deg)';
}
function sway(ts){
  var sp=$('spin'); if(!sp||B.dive){B.raf=0;return}
  sp.style.transform='rotateZ('+(B.rz+(B.drag?0:4.5*Math.sin(ts/2400))).toFixed(2)+'deg)';
  B.raf=requestAnimationFrame(sway);
}
function startB(){ fitB(); if(!reduce&&!B.raf) B.raf=requestAnimationFrame(sway); }
function liftB(f){
  if(B.dive||!$('scene')) return;
  var fi=f===null?-1:lvIdx(f);
  var up=fi===0?20:0; /* цоколь при наведении выезжает из-под земли */
  LV.forEach(function(l,i){var el=$('f3_'+l.f); if(el) el.style.transform='translateZ('+(l.z+ZOFF+up+(fi>=0&&i>fi?13:0))+'px)'});
  $('par').style.transform='translateZ('+(148+ZOFF+up+(fi>=0?13:0))+'px)';
  var c=$('capB'); if(!c) return;
  if(fi<0){c.textContent=capDef();return}
  var o=floorState(f); c.textContent=flName(f)+' · '+(o.names.join(', ')||'свободно')+' · '+fmt(o.a+o.vac)+' м²'+(TOUCH?' · ещё раз — войти':'');
}
function planMini(f){
  var s='<svg class="plan" viewBox="0 0 238 153" preserveAspectRatio="none" aria-hidden="true">'+planBase(f);
  zonesOf(f).forEach(function(z){s+='<polygon class="zone st-'+zi(z).st+'" points="'+ptsStr(z)+'"/>'});
  return s+'<rect class="wall" x="0" y="0" width="238" height="153"/></svg>';
}
function dive(f,done){
  var sc=$('scene'), fi=lvIdx(f), l=LV[fi], sp=$('spin');
  B.dive=true; B.drag=null;
  B.rz=((B.rz+180)%360+360)%360-180; sp.style.transform='rotateZ('+B.rz+'deg)';
  void sc.offsetWidth; sc.classList.add('diving');
  LV.forEach(function(x,i){
    var el=$('f3_'+x.f);
    if(i>fi){el.classList.add('gone');el.style.transform='translateZ('+(x.z+ZOFF+230)+'px)'}
    else if(i<fi) el.classList.add('gone');
    else {el.classList.add('open'); var tp=el.querySelector('.top'); if(!tp){tp=document.createElement('div');tp.className='top';tp.style.transform='translateZ('+x.h+'px)';el.appendChild(tp)} tp.innerHTML=planMini(f); tp.style.background='var(--surface-2)';}
  });
  $('par').classList.add('gone'); $('par').style.transform='translateZ('+(148+ZOFF+250)+'px)';
  var k=Math.min(sc.clientWidth/268,3.2);
  sp.style.transform='rotateZ(0deg)';
  $('tilt').style.transform='scale3d('+k+','+k+','+k+') rotateX(0deg) translateZ('+(-(l.z+l.h+ZOFF))+'px)';
  setTimeout(function(){B.dive=false;B.rz=-36;done()},860);
}
/* The 3D viewer only receives level numbers, areas and status codes.
   The existing app remains the single source of state and the owner of every edit. */
var AR={instance:null,host:null,promise:null,mode:'home',orbit:false,streets:true,colors:true,full:false,selected:0};
var markPaths={
  cube:'M12 2 3 7v10l9 5 9-5V7L12 2Zm0 20V12L3 7m9 5 9-5',
  split:'M2 7l10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
  orbit:'M3 8v5h5M3 13C3 8 8 6 13 6c5.5 0 9 3 9 6s-4 6-10 6c-2 0-3-.2-5-1',
  pause:'M8 5v14M16 5v14',
  expand:'M8 4H4v4M16 4h4v4m0 8v4h-4M8 20H4v-4',
  shrink:'M4 8h4V4M20 8h-4V4m0 16v-4h4M4 16h4v4',
  center:'M4 10l8-7 8 7v10H5V10m5 10v-7h4v7',
  env:'M3 21V7l7-3v17M6 10v1m0 3v1M2 21h20m-5-4v4m-4-4 4-10 5 10h-9',
  plus:'M4 12h16M12 4v16',minus:'M4 12h16',
  moon:'M20.6 14.3A9 9 0 0 1 9.7 3.4a9 9 0 1 0 10.9 10.9Z',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  tasks:'M8 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3M8 3h8v4H8zM8 14l3 3 5-6',
  arrow:'M6 18 18 6M7 6h11v11',
  check:'M5 12l4 4L19 6',
  move:'M7 11V5a2 2 0 0 1 4 0v6-2a1.7 1.7 0 1 1 3.4 0v2-.5a1.7 1.7 0 0 1 3.4 0v1.4c.3-1.6 3.2-1.2 3.2.7V16c0 3-2.6 6-5.6 6H12c-2 0-3.2-1.1-4.5-2.7L3 13.8c-1.3-1.7.7-3.7 2.3-2.3L7 13z',
  status:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16M15 4v16'
};
function arIcon(name){return '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+markPaths[name]+'"/></svg>'}
function arTheme(){
  var t=S.night?'Дневной режим':'Ночной режим';
  return '<button class="bell ar-theme" title="'+t+'" aria-label="'+t+'" data-act="night">'+arIcon(S.night?'sun':'moon')+'</button>';
}
function arTool(action,icon,caption,label){
  return '<button type="button" data-camera="'+action+'" aria-label="'+caption+'" title="'+caption+'">'+arIcon(icon)+(label?'<span>'+label+'</span>':'')+'</button>';
}
function arStatus(){
  if(isLimited()&&!hasStatuses())return null;
  var map={};
  FL.forEach(function(f){map[f]=zonesOf(f).map(function(z){
    var item=zi(z);
    return {area:Math.max(1,item.a),state:item.st};
  });if(!map[f].length)map[f]=[{area:1,state:'vac'}]});
  return map;
}
function arPreview(f){
  var info=$('ar-info'); if(!info)return;
  AR.selected=Number(f);
  document.querySelectorAll('[data-level]').forEach(function(row){row.classList.toggle('watching',+row.dataset.level===+f)});
  info.hidden=!f;
  if(!f){info.textContent='';return}
  var o=floorState(String(f));
  var name=f===-1?'−1 этаж':flName(String(f));
  info.innerHTML='<strong>'+name+'</strong><span>'+esc(o.names.join(' · ')||'Свободно')+'</span><span>'+fmt(o.a+o.vac)+' м²</span>';
}
function arClear(){
  if(AR.instance){AR.instance.destroy();AR.instance=null}
  AR.host=null;AR.selected=0;AR.full=false;AR.orbit=false;AR.mode='home';
  document.body.classList.remove('ar-full');
}
function arSyncButtons(){
  var stage=$('ar-stage');if(!stage)return;
  stage.querySelectorAll('[data-camera]').forEach(function(b){
    var name=b.dataset.camera;
    if(name==='orbit')b.innerHTML=arIcon(AR.orbit?'pause':'orbit')+'<span>'+(AR.orbit?'Пауза':'Облёт')+'</span>';
    if(name==='expand'){
      b.innerHTML=arIcon(AR.full?'shrink':'expand');
      b.setAttribute('aria-label',b.title=AR.full?'Свернуть':'Во весь экран');
    }
    if(name==='env')b.disabled=AR.mode==='floors';
    var pressed={env:AR.streets,orbit:AR.orbit,expand:AR.full,colors:AR.colors,home:AR.mode==='home',floors:AR.mode==='floors'};
    if(name in pressed)b.setAttribute('aria-pressed',String(pressed[name]));
  });
  stage.classList.toggle('ar-show-key',AR.colors);
  document.body.classList.toggle('ar-full',AR.full);
}
function arLoad(){
  if(window.createBahambergView)return Promise.resolve();
  if(!AR.promise)AR.promise=new Promise(function(resolve,reject){
    var tag=document.createElement('script'); tag.src='./bahamberg-view.js?v=aa95433e5a7b';tag.async=true;
    tag.onload=function(){if(window.createBahambergView)resolve();else reject()};
    tag.onerror=reject;document.head.appendChild(tag);
  });
  return AR.promise;
}
function arCreate(host){
  var stage=$('ar-stage');
  // The viewer uses pointer events. Suppress the extra compatibility click
  // that would otherwise land on the newly opened floor plan after a tap.
  host.addEventListener('touchstart',function(e){
    if(e.cancelable&&e.target.tagName==='CANVAS')e.preventDefault();
  },{passive:false});
  function current(){return AR.host===host&&host.isConnected}
  function fallback(){
    if(!current())return;
    arClear();AR.promise=null;
    stage.className='card stage'+(S.night?' night':'');stage.removeAttribute('aria-busy');
    stage.innerHTML=b3d()+'<p class="capline cap-b" id="capB">'+capDef()+'</p>'+arKey();
    startB();
  }
  arLoad().then(function(){
    if(!current())return;
    AR.instance=window.createBahambergView(host,{
      mode:AR.mode,theme:S.night?'dark':'light',streets:AR.streets,fit:.98,
      onSelect:function(f){if(current()&&FL.indexOf(String(f))>=0)enterFloor(String(f))},
      onHover:function(f){if(current())arPreview(f)},
      onSpin:function(v){if(current()){AR.orbit=v;arSyncButtons()}},
      onReady:function(){if(current()){stage.classList.add('is-ready');stage.removeAttribute('aria-busy');arSyncButtons()}},
      onError:fallback
    });
    if(AR.instance&&AR.instance.setOccupancy)AR.instance.setOccupancy(AR.colors?arStatus():null);
  }).catch(fallback);
}
function arCommand(action){
  var scene=AR.instance;
  if(!scene)return;
  switch(action){
    case 'home': case 'floors': AR.mode=action;scene.setMode(action);break;
    case 'orbit': scene.setSpin(!AR.orbit);break;
    case 'plus': scene.zoom(1.19);break;
    case 'minus': scene.zoom(1/1.19);break;
    case 'env': AR.streets=!AR.streets;scene.setStreets(AR.streets);break;
    case 'reset': scene.reset();break;
    case 'colors': if(isLimited()&&!hasStatuses())return; AR.colors=!AR.colors;scene.setOccupancy(AR.colors?arStatus():null);break;
    case 'expand': AR.full=!AR.full;break;
  }
  arSyncButtons();
}
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'&&AR.full&&$('sheetWrap').hidden&&$('pwWrap').hidden)arCommand('expand');
});
function arLevel(f){
  var o=floorState(f);
  var detail=fmt(o.a)+' м²'+(o.vac?' · свободно '+fmt(o.vac)+' м²':'');
  var badge;
  if(isLimited())badge=o.debt?'<span class="ar-sum due">Есть долг</span>':o.vac?'<span class="ar-sum free">Свободно</span>':'';
  else badge=o.debt?'<span class="ar-sum due">'+rub(o.debt)+'</span>':o.vac?'<span class="ar-sum free">Свободно</span>':'<span class="ar-ok" aria-label="Без долгов">'+arIcon('check')+'</span>';
  return '<button class="ar-level" data-level="'+f+'" data-act="floor" data-id="'+f+'"><span class="ar-number">'+flNum(f)+'</span><span class="ar-tenant"><b>'+esc(o.names.join(', ')||'Свободно')+'</b><small>'+detail+'</small></span>'+badge+CHEV+'</button>';
}
function arKey(){
  if(isLimited()&&!hasStatuses())return '';
  var title=isLimited()?'Статус по аренде и коммунальным платежам':'Цвет показывает оплату аренды. Суммы долгов по этажам включают коммунальные платежи.';
  return '<div class="ar-key" title="'+title+'"><span>'+(isLimited()?'Без долга':'Оплачено')+'</span><span>Долг</span><span>Свободно</span></div>';
}
function arModel(){
  return '<section id="ar-stage" aria-busy="true" aria-label="Модель здания" class="ar-stage">'+
  '<div id="ar-canvas"></div><div class="ar-load" role="status">Загрузка модели…</div>'+
  '<div class="ar-top"><div class="ar-glass ar-segment">'+arTool('home','cube','Вид здания','Здание')+arTool('floors','split','Раздвинуть этажи','Этажи')+arTool('orbit','orbit','Вращать модель','Облёт')+'</div>'+
  '<div class="ar-glass">'+arTool('expand','expand','Во весь экран')+'</div></div>'+
  '<div class="ar-glass ar-quick" role="group" aria-label="Планы этажей">'+FL.map(function(f){return '<button data-act="floor" data-id="'+f+'" data-level="'+f+'" title="'+esc(flName(f))+'">'+flNum(f)+'</button>'}).join('')+'</div>'+
  '<div class="ar-glass ar-zoom">'+arTool('env','env','Улицы и озеленение')+arTool('reset','center','Исходный ракурс')+'<hr>'+arTool('plus','plus','Приблизить')+arTool('minus','minus','Отдалить')+'</div>'+
  '<div id="ar-info" class="ar-glass" hidden></div>'+
  '<div class="ar-bottom">'+(isLimited()&&!hasStatuses()?'<span class="ar-glass ar-plan-tip">Выберите этаж, чтобы открыть план</span>':
  '<div class="ar-glass ar-switch">'+arTool('colors','status',isLimited()?'Статусы оплаты на фасаде':'Статусы оплаты аренды на фасаде','Статусы')+arKey()+'</div>')+'</div></section>';
}
function arAside(){
  if(isLimited())return limitedAside();
  var l=live(), d=l.dRent+l.dUtil, occ=Math.round(l.leased/l.total*100), alerts=notices(), pending=S.notes.filter(function(n){return !n.done});
  var owing=T.filter(function(t){return debt(t)>0}).sort(function(a,b){return debt(b)-debt(a)}).slice(0,3).map(function(t){return t.n});
  var h='<aside class="ar-aside"><div class="ar-breakdown card">'+
  '<button class="ar-summary" data-act="rent-now"><span><span class="ar-label">Аренда за '+mLow(CUR)+'</span><b>'+rub(l.got)+'</b><small>из '+rub(l.plan)+'</small></span>'+
  '<span class="ar-progress" style="--ar-p:'+Math.max(0,l.pct)+'%" aria-label="Собрано '+l.pct+'%"><b>'+l.pct+'%</b></span></button>'+
  '<div class="ar-facts"><button data-act="debtors" title="'+esc(owing.join(', ')||'Долгов нет')+'"><small>Вам должны '+arIcon('arrow')+'</small><b'+(d?' class="due"':'')+'>'+rub(d)+'</b></button>'+
  '<button data-act="expenses-now"><small>Расходы за месяц '+arIcon('arrow')+'</small><b>'+rub(expM(CUR))+'</b></button></div></div>';
  h+='<section class="card ar-levels"><div class="ar-line"><h2>По этажам</h2><span>Сдано '+occ+'% из '+fmt(l.leased+l.vac)+' м²</span></div>'+
    '<div class="ar-occupancy"><i style="width:'+occ+'%"></i></div><div class="ar-space"><span>Сдано <b>'+fmt(l.leased)+' м²</b></span><span>Свободно <b>'+fmt(l.vac)+' м²</b></span></div>'+
    '<div class="ar-list">'+FL.map(arLevel).join('')+'</div></section>';
  h+='<section class="card ar-reminder"><button data-act="notif">'+arIcon('tasks')+'<span><b>Задачи и напоминания</b><small>'+
   (pending.length?pending.length+' '+plural(pending.length,'задача','задачи','задач'):'Нет открытых задач')+(notifOn()&&alerts.n?' · '+alerts.n+' '+plural(alerts.n,'напоминание','напоминания','напоминаний'):'')+
   '</small></span></button><button class="ar-add" aria-label="Добавить задачу с напоминанием" title="Добавить задачу" data-act="new-note">'+arIcon('plus')+'</button></section></aside>';
  return h;
}
function renderFacade(){
  var fresh=!AR.host||!AR.host.isConnected;
  if(fresh){
    arClear();
    $('view').innerHTML='<div class="ar-grid"><h1 class="ar-sr">Бахамберг · Управление зданием</h1>'+arModel()+arAside()+'</div>';
    AR.host=$('ar-canvas');arSyncButtons();arCreate(AR.host);
  }else{
    var side=document.querySelector('.ar-aside');if(side)side.outerHTML=arAside();
    if(AR.instance){
      AR.instance.setTheme(S.night?'dark':'light');
      if(AR.instance.setOccupancy)AR.instance.setOccupancy(AR.colors?arStatus():null);
      if(AR.selected)arPreview(AR.selected);
    }
  }
  document.querySelectorAll('.ar-aside [data-level],.ar-quick [data-level]').forEach(function(b){
    function peek(){if(AR.instance)AR.instance.hover(+b.dataset.level)}
    function release(){if(AR.instance)AR.instance.hover(0)}
    b.onpointerenter=function(e){if(e.pointerType==='mouse')peek()};
    b.onpointerleave=release;b.onfocus=function(){if(b.matches(':focus-visible'))peek()};b.onblur=release;
  });
  var stage=$('ar-stage');
  if(stage)stage.onclick=function(e){
    var b=e.target.closest('[data-camera]');if(b)arCommand(b.dataset.camera);
  };
}

/* В «Обзоре» и для учредителя используем только данные открытого плана.
   Признаки задолженности приходят с сервера отдельно от сумм. */
function limitedDue(t){return hasStatuses()&&(t.st==='debt'||t.utilDebt===true)}
function limitedBadge(t){
  if(!t||!hasStatuses())return '';
  if(limitedDue(t)){
    var label=t.st==='debt'?(t.utilDebt?'Долг по аренде и ЖКУ':'Долг по аренде'):'Долг по ЖКУ';
    return '<span class="pill debt">'+label+'</span>';
  }
  if(t.st==='ok')return '<span class="pill ok">Оплачено</span>';
  return '<span class="pill mut">Нет начислений</span>';
}
function limitedAside(){
  var area=T.reduce(function(total,t){return total+Number(t.a||0)},0);
  var vac=vacArea(),total=area+vac,pct=total?Math.round(area/total*100):0;
  var pending=S.notes.filter(function(n){return !n.done}).length;
  var h='<aside class="ar-aside ar-limited"><section class="card">'+
    '<button class="ar-summary" data-act="nav" data-id="arendatory"><span>'+
    '<span class="ar-label">В здании '+arIcon('arrow')+'</span><b>'+T.length+' '+plural(T.length,'арендатор','арендатора','арендаторов')+'</b>'+
    '<small>Сдано '+fmt(area)+' из '+fmt(total)+' м²</small></span>'+
    '<span class="ar-progress" style="--ar-p:'+pct+'%" aria-label="Сдано '+pct+'%"><b>'+pct+'%</b></span></button>';
  if(hasStatuses()){
    var due=T.filter(limitedDue).length;
    h+='<div class="ar-facts"><button data-act="debtors"><small>С задолженностью '+arIcon('arrow')+'</small><b'+(due?' class="due"':'')+'>'+due+'</b></button></div>';
  }
  h+='</section><section class="card ar-levels"><div class="ar-line"><h2>По этажам</h2><span>Свободно '+fmt(vac)+' м²</span></div>'+
    '<div class="ar-list">'+FL.map(arLevel).join('')+'</div></section>';
  return h+'<section class="card ar-reminder"><button data-act="notif">'+arIcon('tasks')+'<span><b>Задачи и напоминания</b><small>'+
    (pending?pending+' '+plural(pending,'задача','задачи','задач'):'Нет открытых задач')+'</small></span>'+CHEV+'</button></section></aside>';
}
function limitedZone(z){
  var i=zi(z),badge=limitedBadge(i.t);
  return '<div class="zcard rise"><h3>'+esc(i.n)+'</h3><div class="kv"><span>Площадь</span><b>'+fmt(i.a)+' м²</b></div>'+
    (badge?'<div class="kv"><span>Статус</span>'+badge+'</div>':'')+'</div>';
}
function limitedSpace(id){
  var z=zById(id);
  if(!z||FL.indexOf(z.f)<0)return;
  S.sel=z.id;S.floor=z.f;S.anim=true;
  S.view='zdanie';render();window.scrollTo(0,0);try{location.hash='zdanie'}catch(e){}
}
function limitedTenants(){
  var vis=T.slice(),list=vis, h='<div class="head"><h1 class="h1">Арендаторы</h1></div><div class="stack">';
  if(hasStatuses()){
    var groups={all:vis,debt:vis.filter(limitedDue),paid:vis.filter(function(t){return t.st==='ok'&&!limitedDue(t)})};
    var active=S.tf==='debt'||S.tf==='paid'?S.tf:'all';
    list=groups[active];
    h+='<div class="chips" role="group" aria-label="Статус оплаты">';
    ['all','debt','paid'].forEach(function(key){
      h+='<button class="chip" data-act="tf" data-id="'+key+'" aria-pressed="'+(active===key)+'">'+
        ({all:'Все',debt:'С долгом',paid:'Оплатили'})[key]+'<small>'+groups[key].length+'</small></button>';
    });
    h+='</div>';
  }
  h+='<div class="rows lim-rows">';
  if(!list.length) h+='<div class="empty">'+(hasStatuses()&&S.tf==='debt'?'Задолженности нет':'Нет арендаторов')+'</div>';
  list.sort(function(a,b){return (Number(tfl(b))||-2)-(Number(tfl(a))||-2)||a.n.localeCompare(b.n,'ru')});
  list.forEach(function(t){
    var zones=ZL.filter(function(z){return z.t===t.id&&FL.indexOf(z.f)>=0});
    var floors=FL.filter(function(f){return zones.some(function(z){return z.f===f})});
    var where=floors.length?floors.map(function(f){return f==='-1'?'−1 этаж':flName(f)}).join(', '):'Вне плана';
    h+='<div class="row">'+(zones.length?'<button class="rmain" data-act="tenant-space" data-id="'+esc(zones[0].id)+'">':'<div class="rmain">')+
      '<span class="fl-badge" aria-hidden="true">'+(floors.length?flNum(floors[0]):'·')+'</span><span class="tx"><b>'+esc(t.n)+'</b><span class="s">'+where+' · '+fmt(t.a)+' м²</span></span>'+
      limitedBadge(t)+(zones.length?CHEV+'</button>':'</div>')+'</div>';
  });
  $('view').innerHTML=h+'</div></div>';
}
function renderLimited(){
  S.edit=false;
  if(S.view==='arendatory')limitedTenants();
  else if(S.floor!==null)renderFloor();
  else renderFacade();
}

function nameLines(n,w){
  if(n.length*5.3<=w-8) return [n];
  var p=n.split(' '); if(p.length<2) return [n];
  var mid=Math.ceil(p.length/2); return [p.slice(0,mid).join(' '),p.slice(mid).join(' ')];
}
function planBase(f){
  var s='<rect class="slab" x="0" y="0" width="238" height="153"/>', x;
  [[1.5,40.5],[60,26],[88,25],[115,22],[139,39],[180,56.5]].forEach(function(r){s+='<rect class="core" x="'+r[0]+'" y="1.5" width="'+r[1]+'" height="24"/>'});
  s+='<path class="thin" d="M88 1.5l25 24M113 1.5l-25 24M115 1.5l22 24M137 1.5l-22 24"/>';
  for(x=184;x<236;x+=4) s+='<line class="thin" x1="'+x+'" y1="3" x2="'+x+'" y2="24"/>';
  return s+'<line class="thin" x1="182" y1="13.5" x2="236" y2="13.5"/>';
}
function planSvg(f){
  var ed=S.edit&&isManager(), x, y, s='<svg class="plan'+(S.anim?' rise':'')+(ed?' ed':'')+'" id="plan" viewBox="0 0 262 196" role="group" aria-label="План: '+flName(f)+'"><g transform="translate(15,27)">';
  if(f!=='-1'){ s+='<rect class="ext" x="2" y="-21" width="42" height="19"/>'; for(x=8;x<40;x+=4) s+='<line class="thin" x1="'+x+'" y1="-19" x2="'+x+'" y2="-4"/>'; }
  s+=planBase(f);
  if(ed){ for(x=11.5;x<SX1;x+=10) s+='<line class="grid" x1="'+x+'" y1="'+SY0+'" x2="'+x+'" y2="'+SY1+'"/>'; for(y=11.5;y<SY1;y+=10) s+='<line class="grid" x1="'+SX0+'" y1="'+y+'" x2="'+SX1+'" y2="'+y+'"/>'; }
  var zs=zonesOf(f).slice().sort(function(a,b){return (a.id===S.sel)-(b.id===S.sel)}), selZ=null;
  zs.forEach(function(z,k){
    var i=zi(z), sel=S.sel===z.id, dim=!ed&&S.sel&&!sel, c=cen(z), b=bb(z), w=b.x1-b.x0, hh=b.y1-b.y0, cx=c[0].toFixed(1); if(sel) selZ=z;
    s+='<polygon id="zr_'+z.id+'" class="zone'+(S.anim?' in':'')+' st-'+i.st+(sel?' sel':'')+(dim?' dim':'')+'" style="animation-delay:'+(k*80+120)+'ms" tabindex="0" role="button" aria-pressed="'+sel+'" aria-label="'+esc(i.n+', '+i.a+' м²')+'" data-act="zone" data-id="'+z.id+'"'+(ed?' data-zd="1"':'')+' points="'+ptsStr(z)+'"/>';
    if(w>=30&&hh>=16){
      var ln=nameLines(i.n,w), tall=hh>=34, ty=c[1]+3-(ln.length-1)*5-(tall?5:0);
      s+='<text id="zt_'+z.id+'" class="zt'+(dim?' dim':'')+'" x="'+cx+'" y="'+ty.toFixed(1)+'" text-anchor="middle">';
      ln.forEach(function(t,j){s+='<tspan x="'+cx+'" dy="'+(j?10:0)+'">'+esc(t)+'</tspan>'});
      if(tall) s+='<tspan class="za" x="'+cx+'" dy="11">'+i.a+' м²</tspan>';
      s+='</text>';
    }
  });
  if(f==='1') s+='<rect class="lobby" x="121" y="128" width="60.5" height="25"/><text class="cap" x="151" y="143" text-anchor="middle">ВХОД</text>';
  s+='<rect class="wall" x="0" y="0" width="238" height="153"/>';
  [0,60.5,121,181.5,238].forEach(function(ax,ai){
    [0,51,102,153].forEach(function(ay){s+='<rect class="col" x="'+(ax-1.8)+'" y="'+(ay-1.8)+'" width="3.6" height="3.6"/>'});
    s+='<text class="ax" x="'+ax+'" y="164" text-anchor="middle">'+(ai+1)+'</text>';
  });
  ['Г','В','Б','А'].forEach(function(c,ci){s+='<text class="ax" x="-8.5" y="'+(ci*51+2.2)+'" text-anchor="middle">'+c+'</text>'});
  if(ed&&selZ){
    var p=selZ.pts, n=p.length, i;
    for(i=0;i<n;i++){var q=p[(i+1)%n]; s+='<circle class="he'+(S.esel===i?' on':'')+'" id="ze_'+i+'" data-ze="'+i+'" data-id="'+selZ.id+'" cx="'+((p[i][0]+q[0])/2)+'" cy="'+((p[i][1]+q[1])/2)+'" r="3.4"/>';}
    for(i=0;i<n;i++) s+='<rect class="hd'+(S.vsel===i?' on':'')+'" id="zv_'+i+'" data-zv="'+i+'" data-id="'+selZ.id+'" x="'+(p[i][0]-4.5)+'" y="'+(p[i][1]-4.5)+'" width="9" height="9" rx="2.6"/>';
  }
  return s+'</g></svg>';
}
function dimText(z){var n=z.pts.length;return 'На плане '+geom(z)+' м² · '+n+' '+plural(n,'угол','угла','углов')}
function zonePanel(){
  var z=S.sel?zById(S.sel):null;
  if(!z) return '<div class="zcard"><p class="hint" style="margin:0">Выберите помещение на плане</p></div>';
  if(isLimited())return limitedZone(z);
  var i=zi(z), h='<div class="zcard rise">';
  if(i.vac){
    h+='<h3>Свободно</h3><p class="hint" style="margin:0 0 8px">'+flName(z.f)+'</p><div class="kv"><span>Площадь</span><b>'+i.a+' м²</b></div><div class="kv"><span>Ориентир аренды</span><b>'+rub(i.a*1000)+' <span class="ex">оценка</span></b></div></div>';
    return h;
  }
  var t=i.t, d=debt(t);
  h+='<h3>'+esc(t.n)+'</h3><p class="hint" style="margin:0 0 8px">'+esc(t.kind)+'</p>';
  h+='<div class="kv"><span>Площадь</span><b>'+i.a+' м²</b></div><div class="kv"><span>Аренда в месяц</span><b>'+(t.rent?rub(t.rent):'льготно')+'</b></div>';
  h+='<div class="kv"><span>'+M_FULL[mM(CUR)]+'</span><b>'+(!t.rent?'не начисляется':rentDue(t)?'<span class="pill debt">не оплачено</span>':'<span class="pill ok">✓ оплачено</span>')+'</b></div>';
  if(d>0) h+='<div class="kv"><span>Долг</span><b style="color:var(--debt)">'+rub(d)+'</b></div>';
  return h+'<div class="btn-row"><button class="btn pri" data-act="open-t" data-id="'+t.id+'">Карточка арендатора</button></div></div>';
}
function editPanel(){
  var z=S.sel?zById(S.sel):null;
  if(!z||z.f!==S.floor) return '<div class="zcard"><p class="hint" style="margin:0">Выберите блок. Тяните углы и стороны.</p></div>';
  var h='<div class="zcard"><div class="field" style="margin-top:0"><label for="zTenant">Кто здесь</label><select id="zTenant"><option value="">Свободно</option>';
  T.filter(act).forEach(function(t){h+='<option value="'+t.id+'"'+(z.t===t.id?' selected':'')+'>'+esc(t.n)+'</option>'});
  h+='</select></div><div class="field"><label for="zA">Площадь, м²</label><input id="zA" inputmode="numeric" autocomplete="off" value="'+zArea(z)+'"></div><p class="hint" id="zDim">'+dimText(z)+'</p>';
  h+='<div class="btn-row"><button class="btn sm" data-act="z-vadd">+ Угол</button><button class="btn sm" data-act="z-vdel"'+(S.vsel==null||z.pts.length<=3?' disabled':'')+'>− Угол</button></div>';
  return h+'<div class="btn-row" id="zDel"><button class="btn danger" data-act="z-del">Удалить блок</button></div></div>';
}
function renderFloor(){
  var f=S.floor, o=floorState(f), zs=zonesOf(f), h='';
  h+='<div class="head"><div><button class="btn sm ghost" data-act="facade" style="margin-bottom:10px">← Здание</button><h1 class="h1">'+flName(f)+'</h1><p>'+fmt(o.a)+' м² сдано'+(o.vac?' · '+o.vac+' м² свободно':'')+'</p></div>';
  h+='<div class="lift" role="group" aria-label="Этаж">'; FL.forEach(function(x){h+='<button data-act="floor" data-id="'+x+'" aria-pressed="'+(x===f)+'" aria-label="'+flName(x)+'">'+flNum(x)+'</button>'}); h+='</div></div>';
  h+='<div class="bld"><section class="card" style="padding:10px"><div id="planBox">'+planSvg(f)+'</div>'+(isManager()?'<div class="btn-row" style="margin:4px 4px 4px">'+(S.edit?'<button class="btn" data-act="z-add">+ Блок</button><button class="btn pri" data-act="edit-off">Готово</button>':'<button class="btn" data-act="edit-on">Изменить планировку</button>')+'</div>':'')+'</section>';
  h+='<div class="stack'+(isLimited()?' lim-zones':'')+'" id="zoneSide">'+(isManager()&&S.edit?editPanel():zonePanel())+'<section class="card"><div class="fl-list">';
  if(!zs.length) h+='<div class="empty">Блоков нет</div>';
  zs.forEach(function(z){
    var i=zi(z);
    if(isLimited()){
      h+='<button class="fl-row" data-act="zone" data-id="'+esc(z.id)+'" aria-pressed="'+(S.sel===z.id)+'"><span class="who"><b>'+esc(i.n)+'</b><span>'+fmt(i.a)+' м²</span></span>'+limitedBadge(i.t)+'</button>';
      return;
    }
    h+='<button class="fl-row" data-act="zone" data-id="'+z.id+'" aria-pressed="'+(S.sel===z.id)+'"><span class="who"><b>'+esc(i.n)+'</b><span>'+i.a+' м²'+(i.vac?'':' · '+(i.t.rent?fmt(i.t.rent)+' ₽':'льготно'))+'</span></span>'+(i.st==='vac'?'<span class="pill idle">свободно</span>':i.st==='debt'?'<span class="pill debt">'+fmt(debt(i.t))+'</span>':'<span class="pill ok">✓</span>')+'</button>';
  });
  h+='</div></section></div></div>';
  $('view').innerHTML=h;
}
function enterFloor(f){
  var done=function(){S.anim=true; S.floor=f; S.vsel=null; S.esel=null; var zs=zonesOf(f); S.sel=(!S.edit&&zs.length===1)?zs[0].id:null; render(); window.scrollTo(0,0)};
  if(S.floor===null&&$('scene')&&!reduce){
    var scene=$('scene');
    dive(f,function(){if(scene.isConnected&&S.ready)done()});
  }else done();
}
/* правка блоков: многоугольник — точки, стороны, перенос */
var zdrag=null;
function svgPt(ev){var svg=$('plan'), pt=svg.createSVGPoint(); pt.x=ev.clientX; pt.y=ev.clientY; pt=pt.matrixTransform(svg.getScreenCTM().inverse()); return {x:pt.x-15,y:pt.y-27}}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function syncZ(z){
  var r=$('zr_'+z.id), p=z.pts, n=p.length, i, e; if(r) r.setAttribute('points',ptsStr(z));
  var t=$('zt_'+z.id); if(t) t.style.display='none';
  for(i=0;i<n;i++){
    e=$('zv_'+i); if(e&&e.getAttribute('data-id')===z.id){e.setAttribute('x',p[i][0]-4.5);e.setAttribute('y',p[i][1]-4.5);}
    e=$('ze_'+i); if(e&&e.getAttribute('data-id')===z.id){var q=p[(i+1)%n];e.setAttribute('cx',(p[i][0]+q[0])/2);e.setAttribute('cy',(p[i][1]+q[1])/2);}
  }
  var dm=$('zDim'); if(dm&&S.sel===z.id) dm.textContent=dimText(z);
}
document.addEventListener('pointerdown',function(ev){
  if(!ev.target.closest) return;
  if(ev.pointerType&&ev.pointerType!=='mouse'){B.touchT=Date.now(); if(B.tapF&&!ev.target.closest('#scene')){B.tapF=null;liftB(null)}}
  if(ev.target.closest('.dn')) return;
  if(ev.target.closest('#scene')){
    if(B.dive) return;
    var fe=ev.target.closest('.f3');
    B.drag={x:ev.clientX,y:ev.clientY,rz:B.rz,tx:B.tx,moved:false,pt:ev.pointerType||'mouse',f:fe?fe.getAttribute('data-id'):null};
    clearTimeout(B.lp);
    if(B.drag.pt!=='mouse'&&B.drag.f) B.lp=setTimeout(function(){
      var d=B.drag; if(!d||d.moved||!d.f) return;
      B.drag=null; B.skip=Date.now(); B.tapF=null; try{if(navigator.vibrate) navigator.vibrate(12)}catch(e){}
      enterFloor(d.f);
    },520);
    return;
  }
  if(!S.edit||!$('plan')) return;
  var el=ev.target.closest('[data-zv],[data-ze],[data-zd]'); if(!el) return;
  var z=zById(el.getAttribute('data-id')); if(!z) return;
  if(!unlocked()){ev.preventDefault();expireIfNeeded();return}
  var p=svgPt(ev), mode=el.hasAttribute('data-zv')?'v':el.hasAttribute('data-ze')?'e':'move', idx=parseInt(el.getAttribute('data-zv')||el.getAttribute('data-ze')||'0',10);
  if(mode==='v'){S.vsel=idx;S.esel=null} else if(mode==='e'){S.esel=idx;S.vsel=null} else if(S.sel!==z.id){S.vsel=null;S.esel=null}
  zdrag={z:z,mode:mode,idx:idx,sx:p.x,sy:p.y,op:z.pts.map(function(q){return q.slice()}),moved:false};
  ev.preventDefault();
});
document.addEventListener('pointermove',function(ev){
  if(B.drag){
    var ddx=ev.clientX-B.drag.x, ddy=ev.clientY-B.drag.y;
    if(Math.abs(ddx)>6||Math.abs(ddy)>6){B.drag.moved=true;clearTimeout(B.lp)}
    if(B.drag.moved){
      B.rz=B.drag.rz-ddx*0.45;
      B.tx=Math.max(30,Math.min(76,B.drag.tx-ddy*0.22));
      if(!B.dive&&$('tilt')) $('tilt').style.transform='scale3d('+B.k+','+B.k+','+B.k+') rotateX('+B.tx.toFixed(1)+'deg)';
      if(!B.raf&&$('spin')) $('spin').style.transform='rotateZ('+B.rz.toFixed(1)+'deg)';
    }
    return;
  }
  if(!zdrag||!$('plan')) return;
  var p=svgPt(ev), d=zdrag, z=d.z, n=d.op.length, dx=Math.round((p.x-d.sx)/2.5)*2.5, dy=Math.round((p.y-d.sy)/2.5)*2.5;
  var ids=d.mode==='move'?d.op.map(function(_,i){return i}):d.mode==='v'?[d.idx]:[d.idx,(d.idx+1)%n];
  var x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; ids.forEach(function(i){x0=Math.min(x0,d.op[i][0]);x1=Math.max(x1,d.op[i][0]);y0=Math.min(y0,d.op[i][1]);y1=Math.max(y1,d.op[i][1])});
  dx=clamp(dx,SX0-x0,SX1-x1); dy=clamp(dy,SY0-y0,SY1-y1);
  if(!dx&&!dy&&!d.moved) return;
  ids.forEach(function(i){z.pts[i]=[Math.round((d.op[i][0]+dx)*10)/10,Math.round((d.op[i][1]+dy)*10)/10]});
  d.moved=true; syncZ(z);
});
function dragEnd(){
  if(B.drag){
    var d0=B.drag; B.drag=null; clearTimeout(B.lp);
    if(d0.moved){B.skip=Date.now();return}
    if(d0.pt!=='mouse'){           /* палец: первое касание выделяет этаж, второе по тому же — вход */
      B.skip=Date.now(); B.touchT=Date.now();
      if(!d0.f){B.tapF=null;liftB(null)}
      else if(B.tapF===d0.f){B.tapF=null;enterFloor(d0.f)}
      else {B.tapF=d0.f;liftB(d0.f)}
    }
    return;
  }
  if(!zdrag) return;
  var d=zdrag; zdrag=null; S.sel=d.z.id;
  if(d.moved&&d.mode!=='move'&&!d.z.t) d.z.a=null;
  render();
}
document.addEventListener('pointerup',dragEnd); document.addEventListener('pointercancel',dragEnd);
document.addEventListener('mouseover',function(ev){if(Date.now()-B.touchT<900) return; var el=ev.target.closest&&ev.target.closest('.f3'); if(el) liftB(el.getAttribute('data-id')); else if(ev.target.closest&&!ev.target.closest('#scene')) liftB(null);});
document.addEventListener('focusin',function(ev){var el=ev.target.closest&&ev.target.closest('.f3'); if(el) liftB(el.getAttribute('data-id'));});
window.addEventListener('resize',fitB);

/* ================= АРЕНДАТОРЫ ================= */
function renderTenants(){
  var m=S.tm, l=live(m), vis=T.filter(function(t){return act(t)||debt(t)>0||rec(t,m)});
  var deb=vis.filter(function(t){return debt(t)>0}), paid=vis.filter(function(t){var c=rec(t,m);return c&&c.due>0&&c.paid>=c.due});
  var h='<div class="head"><h1 class="h1">Арендаторы</h1>'+mStep('tm',m,minT(),CUR)+'</div><div class="stack">';
  h+='<section class="card"><div class="card-h"><h2>Аренда за '+mLow(m)+'</h2><span class="side">собрано '+l.pct+'%</span></div><div class="prog" role="img" aria-label="Собрано '+l.pct+' процентов"><i style="width:'+l.pct+'%"></i></div><p class="hint">'+rub(l.got)+' из '+rub(l.plan)+(l.dRent+l.dUtil?' · общий долг '+rub(l.dRent+l.dUtil):'')+'</p></section>';
  h+='<div class="chips" role="group" aria-label="Фильтр"><button class="chip" data-act="tf" data-id="all" aria-pressed="'+(S.tf==='all')+'">Все<small>'+vis.length+'</small></button><button class="chip" data-act="tf" data-id="debt" aria-pressed="'+(S.tf==='debt')+'">Должники<small>'+deb.length+'</small></button><button class="chip" data-act="tf" data-id="paid" aria-pressed="'+(S.tf==='paid')+'">Оплатили<small>'+paid.length+'</small></button><button class="chip" data-act="recon">Сверка</button>'+(isManager()?'<button class="chip" data-act="t-new">+ Арендатор</button>':'')+'</div>';
  var list=(S.tf==='debt'?deb:S.tf==='paid'?paid:vis).slice().sort(function(a,b){return debt(b)-debt(a)});
  h+='<div class="rows">';
  if(!list.length) h+='<div class="empty">Здесь пусто</div>';
  list.forEach(function(t){
    var c=rec(t,m), d=debt(t), f=tfl(t), a;
    if(!c) a='<span class="pill mut">—</span>';
    else if(!c.due) a='<span class="pill mut">'+(t.rent?'не начислено':'льготно')+'</span>';
    else if(c.paid<=0&&!isManager()) a='<span class="pill debt">К оплате '+fmt(c.due)+'</span>';
    else if(c.paid<=0) a='<button class="btn pri sm" data-act="pay" data-id="'+t.id+'">Получил '+fmt(c.due)+'</button>';
    else if(c.paid<c.due) a='<span class="pill idle">'+fmt(c.paid)+' из '+fmt(c.due)+'</span>';
    else a='<span class="pill ok">✓ '+fmt(c.paid)+'</span>';
    h+='<div class="row"><button class="rmain" data-act="open-t" data-id="'+t.id+'"><span class="fl-badge">'+(f?flNum(f):'·')+'</span><span class="tx"><b>'+esc(t.n)+'</b><span class="s">'+t.a+' м²'+(t.kind?' · '+esc(t.kind):'')+(act(t)?'':' · выехал')+'</span>'+(d>0?'<span class="w">долг '+rub(d)+'</span>':'')+'</span></button><div class="ract">'+a+'</div></div>';
  });
  h+='</div></div>';
  $('view').innerHTML=h;
}
function readStatus(st){
  if(!st)return '<span></span>';
  var label=st==='ok'?'Оплачено':st==='part'?'Частично оплачено':'Не оплачено';
  return '<span class="rc-c '+st+'" role="img" aria-label="'+label+'" title="'+label+'">'+(st==='ok'?'✓':st==='part'?'½':'×')+'</span>';
}
function reconSheet(){
  var ms=[], i, lo=minT(); for(i=Math.max(lo,S.rw-5);i<=S.rw;i++) ms.push(i);
  var h=shHead('Сверка оплат','Клетка — оплачено или нет')+mStep('rc-w',S.rw,Math.min(CUR,lo+5),CUR)+'<div class="tbl-w" style="margin-top:8px"><table class="tbl rc"><thead><tr><th></th>';
  ms.forEach(function(m){h+='<th>'+(isManager()?'<button class="rc-h" data-act="rc-all" data-id="'+m+'" aria-label="'+mName(m)+': все оплатили">'+mShort(m)+'<br>все ✓</button>':'<span title="'+mName(m)+'">'+mShort(m)+'</span>')+'</th>'});
  h+='</tr></thead><tbody>';
  T.filter(function(t){return ms.some(function(m){var c=rec(t,m);return c&&c.due>0})}).forEach(function(t){
    h+='<tr><td>'+esc(t.n)+'</td>';
    ms.forEach(function(m){var c=rec(t,m), st=c&&c.due?(c.paid>=c.due?'ok':c.paid>0?'part':'no'):'';
      h+='<td>'+(!isManager()?readStatus(st):st?'<button class="rc-c '+st+'" data-act="rc" data-id="'+t.id+'|'+m+'" aria-label="'+esc(t.n+', '+mName(m)+': '+(st==='ok'?'оплачено':st==='part'?'частично':'не оплачено'))+'">'+(st==='ok'?'✓':st==='part'?'½':'×')+'</button>':'')+'</td>'});
    h+='</tr>';
  });
  openSheet(h+'</tbody></table></div><div class="btn-row"><button class="btn pri" data-act="close">Готово</button></div>');
}
function strip(t){
  var h='<div class="strip" role="img" aria-label="Оплата аренды по месяцам">', i, st, c;
  for(i=CUR-11;i<=CUR;i++){
    c=rec(t,i); st=!c||!c.due?'':(c.paid>=c.due?'paid':'due');
    h+='<div class="m '+st+'"><i>'+(st==='paid'?'✓':st==='due'?'×':'·')+'</i><span>'+mShort(i)+'</span></div>';
  }
  return h+'</div>';
}
function tenantSheet(id){
  var t=tById(id), m=S.tm, c=rec(t,m), d=debt(t), rd=rentDue(t,m), ud=utilDue(t), old=rentDebt(t)-rd, f=tfl(t), h='';
  S.sheetT=id;
  h+=shHead(esc(t.n),esc(t.kind||'')+(t.kind?' · ':'')+(f?flName(f)+' · ':'')+t.a+' м²'+(act(t)?'':' · выехал'));
  if(d>0){
    h+='<div class="bal debt"><div class="lbl">Долг</div><div class="big">'+rub(d)+'</div>';
    if(old>0) h+='<div class="kv"><span>за другие месяцы</span><b>'+rub(old)+'</b></div>';
    if(rd>0) h+='<div class="kv"><span>аренда за '+mLow(m)+'</span><b>'+rub(rd)+'</b></div>';
    if(ud>0) h+='<div class="kv"><span>коммуналка</span><b>'+rub(ud)+'</b></div>';
    h+='</div>';
    if(isManager()) h+='<div class="btn-row" id="wipeRow"><button class="btn danger sm" data-act="debt-wipe" data-id="'+t.id+'">Списать долг</button></div>';
  } else h+='<div class="bal"><div class="lbl">Баланс</div><div class="big">Долгов нет</div></div>';
  if(c&&!isManager()){
    h+='<div class="sec"><div class="lbl">Оплата за '+mLow(m)+'</div><div class="kv"><span>Начислено</span><b>'+rub(c.due)+'</b></div><div class="kv"><span>Получено</span><b>'+rub(c.paid)+'</b></div></div>';
  } else if(c&&c.due>0){
    h+='<div class="sec"><div class="lbl">Оплата за '+mLow(m)+'</div><div class="inline" style="margin-top:8px"><div class="field"><label for="payAmt">Получено, ₽</label><input id="payAmt" inputmode="numeric" autocomplete="off" value="'+(c.paid||'')+'" placeholder="'+c.due+'"></div><button class="btn pri" data-act="pay-save" data-id="'+t.id+'">Записать</button></div>';
    if(rd>0) h+='<div class="btn-row"><button class="btn" data-act="pay-full" data-id="'+t.id+'">Получил всю сумму · '+fmt(c.due)+'</button></div>';
    h+='</div>';
  }
  if(isManager()&&old>0) h+='<div class="sec"><div class="lbl">В счёт долга</div><div class="inline" style="margin-top:8px"><div class="field"><label for="debtPay">Получили, ₽</label><input id="debtPay" inputmode="numeric" autocomplete="off"></div><button class="btn" data-act="debt-pay" data-id="'+t.id+'">Записать</button></div><p class="err" id="debtErr" hidden></p></div>';
  h+='<div class="sec"><div class="lbl">Договор</div><div class="kv"><span>Аренда в месяц</span><b>'+(t.rent?rub(t.rent):'льготно')+'</b></div>';
  if(t.rent&&t.a) h+='<div class="kv"><span>Ставка</span><b>'+fmt(t.rent/t.a)+' ₽ за м²</b></div>';
  h+='<div class="kv"><span>Начало</span><b>'+(t.from?dLong(t.from):mName(t.start).toLowerCase())+'</b></div>';
  h+='<div class="kv"><span>Окончание</span><b'+(t.to?'':' class="muted"')+'>'+(t.to?dLong(t.to):'не указано')+'</b></div>';
  if(t.rent) h+='<div class="kv"><span>Оплата до</span><b>'+(t.pday||5)+'-го числа</b></div>';
  h+='</div>';
  if(t.rent) h+='<div class="sec"><div class="lbl">12 месяцев</div>'+strip(t)+'</div>';
  h+='<div class="btn-row"><button class="btn pri" data-act="hist" data-id="'+t.id+'">История и каникулы</button></div>';
  h+='<div class="btn-row"><button class="btn" data-act="show-floor" data-id="'+t.id+'">На плане</button>'+(isManager()?'<button class="btn" data-act="t-edit" data-id="'+t.id+'">Изменить</button>':'')+'</div>';
  openSheet(h);
}
/* история по месяцам: начислено и получено правятся вручную; 0 в «Начислено» — каникулы */
function histRow(t,i){
  var c=rec(t,i)||{due:0,paid:0}, st=c.due>0?(c.paid>=c.due?'ok':c.paid>0?'part':'no'):'';
  if(!isManager())return '<div class="hrow"><span class="hm">'+mShort(i)+' '+String(mY(i)).slice(2)+'</span><span class="hval">'+fmt(c.due)+'</span><span class="hval">'+fmt(c.paid)+'</span>'+readStatus(st)+'</div>';
  return '<div class="hrow" id="hr_'+i+'"><span class="hm">'+mShort(i)+' '+String(mY(i)).slice(2)+(c.due===0&&t.rent>0?'<small>не начислено</small>':'')+'</span>'+
    '<input inputmode="numeric" autocomplete="off" aria-label="Начислено, '+mName(i)+'" id="hd_'+i+'" data-h="due" data-t="'+t.id+'" data-i="'+i+'" value="'+c.due+'">'+
    '<input inputmode="numeric" autocomplete="off" aria-label="Получено, '+mName(i)+'" id="hp_'+i+'" data-h="paid" data-t="'+t.id+'" data-i="'+i+'" value="'+c.paid+'">'+
    (st?'<button class="rc-c '+st+'" data-act="h-ok" data-id="'+t.id+'|'+i+'" aria-label="'+mName(i)+': оплачено полностью">'+(st==='ok'?'✓':st==='part'?'½':'×')+'</button>':'<span></span>')+'</div>';
}
function histUpd(t,i){
  var r=$('hr_'+i); if(!r) return;
  var c=rec(t,i)||{due:0,paid:0}, st=c.due>0?(c.paid>=c.due?'ok':c.paid>0?'part':'no'):'', d=$('hd_'+i), p=$('hp_'+i), tmp=document.createElement('div');
  r.firstChild.innerHTML=mShort(i)+' '+String(mY(i)).slice(2)+(c.due===0&&t.rent>0?'<small>не начислено</small>':'');
  if(d&&document.activeElement!==d) d.value=c.due; if(p&&document.activeElement!==p) p.value=c.paid;
  tmp.innerHTML=st?'<button class="rc-c '+st+'" data-act="h-ok" data-id="'+t.id+'|'+i+'" aria-label="'+mName(i)+': оплачено полностью">'+(st==='ok'?'✓':st==='part'?'½':'×')+'</button>':'<span></span>';
  r.replaceChild(tmp.firstChild,r.lastChild);
}
function histSheet(id){
  var t=tById(id), e=t.end==null?CUR:Math.min(CUR,t.end), i, h=shHead('История · '+esc(t.n),isManager()?'0 в «Начислено» — каникулы. Неполный месяц — впишите свою сумму.':'Начисления и оплаты по месяцам, ₽');
  if(isManager()) h+='<div class="btn-row" style="margin-top:6px"><button class="btn sm" data-act="h-all" data-id="'+id+'">Всё оплачено</button><span id="hClr" style="display:contents"><button class="btn sm danger" data-act="h-clear" data-id="'+id+'">Очистить историю</button></span></div>';
  h+='<div class="hrow hhead"><span>Месяц</span><span>Начислено</span><span>Получено</span><span></span></div>';
  for(i=e;i>=t.start;i--) h+=histRow(t,i);
  openSheet(h+'<div class="btn-row"><button class="btn pri" data-act="open-t" data-id="'+id+'">Готово</button></div>');
}
function tenantForm(id){
  var t=id?tById(id):null; S.form={tid:id||null};
  var h=shHead(t?'Арендатор':'Новый арендатор','');
  h+='<div class="field"><label for="tfName">Название</label><input id="tfName" autocomplete="off" maxlength="60" value="'+(t?esc(t.n):'')+'"'+(t?'':' data-autofocus')+'></div>';
  h+='<div class="field"><label for="tfKind">Чем занимается</label><input id="tfKind" autocomplete="off" maxlength="60" value="'+(t?esc(t.kind||''):'')+'" placeholder="офис, магазин, кафе"></div>';
  h+='<div class="two"><div class="field"><label for="tfRent">Аренда в месяц, ₽</label><input id="tfRent" inputmode="numeric" autocomplete="off" value="'+(t?t.rent:'')+'" placeholder="0 — льготно"></div><div class="field"><label for="tfArea">Площадь, м²</label><input id="tfArea" inputmode="numeric" autocomplete="off" value="'+(t?t.a:'')+'"></div></div>';
  h+='<div class="two"><div class="field"><label for="tfFrom">Начало договора'+(t&&!t.from?' · сейчас '+mShort(t.start)+' '+mY(t.start):'')+'</label><input id="tfFrom" type="date" min="2015-01-01" value="'+(t&&t.from?t.from:'')+'"></div><div class="field"><label for="tfTo">Окончание договора</label><input id="tfTo" type="date" value="'+(t&&t.to?t.to:'')+'"></div></div>';
  h+='<div class="two"><div class="field"><label for="tfDay">Оплата до, число</label><input id="tfDay" inputmode="numeric" autocomplete="off" value="'+(t&&t.pday?t.pday:5)+'"></div><div class="field"><label for="tfPrev">Старый долг, ₽</label><input id="tfPrev" inputmode="numeric" autocomplete="off" value="'+(t?t.prev:'0')+'"></div></div>';
  h+='<p class="err" id="tfErr" hidden></p><div class="btn-row"><button class="btn pri" data-act="t-save">'+(t?'Сохранить':'Добавить')+'</button></div>';
  if(t&&act(t)) h+='<div class="btn-row" id="tfOut"><button class="btn danger" data-act="t-out">Арендатор выехал</button></div>';
  openSheet(h);
}
function saveTenant(){
  var n=$('tfName').value.trim(), kind=$('tfKind').value.trim(), rent=Math.max(0,Math.round(num($('tfRent').value))), a=Math.max(0,Math.round(num($('tfArea').value)));
  var prev=Math.max(0,Math.round(num($('tfPrev').value))), from=$('tfFrom').value, to=$('tfTo').value, pday=Math.max(1,Math.min(28,Math.round(num($('tfDay').value))||5)), er=$('tfErr'), t, ns;
  if(!n){er.textContent='Впишите название';er.hidden=false;$('tfName').focus();return}
  if(from&&idxOf(from)>CUR){er.textContent='Начало договора — в будущем. Проверьте дату';er.hidden=false;$('tfFrom').focus();return}
  if(S.form.tid){
    t=tById(S.form.tid); t.n=n; t.kind=kind; t.a=a; t.prev=prev; t.pday=pday; t.to=to||null;
    if(t.rent!==rent){ t.rent=rent; var c=rec(t,CUR); if(c&&act(t)&&c.paid===0) c.due=rent; }
    if(from){ ns=idxOf(from); t.from=from;
      if(ns!==t.start){ Object.keys(t.led).forEach(function(k){if(+k<ns&&t.led[k].paid===0) delete t.led[k]}); t.start=ns; }
    }
    ensureMonths(); closeSheet(); render(); tenantSheet(t.id); toast('Сохранено');
  } else {
    ns=from?idxOf(from):CUR;
    t={id:'t'+(++S.seq),n:n,kind:kind,a:a,rent:rent,prev:prev,pday:pday,start:ns,from:from||null,to:to||null,led:{}}; T.push(t);
    ensureMonths(); closeSheet(); S.view='arendatory'; S.tm=CUR; S.tf='all'; render(); toast('Добавлен. Закрепите за ним блок на плане');
  }
}
function payOld(t,amt){
  var left=amt, used=Math.min(left,t.prev), ks; t.prev-=used; left-=used;
  ks=Object.keys(t.led).map(Number).sort(function(a,b){return a-b});
  ks.forEach(function(k){var c=t.led[k], need=Math.max(0,c.due-c.paid), x=Math.min(left,need); c.paid+=x; left-=x;});
  return amt-left;
}

/* ================= НАПОМИНАНИЯ ================= */
function todayIso(){var n=new Date();return n.getFullYear()+'-'+('0'+(n.getMonth()+1)).slice(-2)+'-'+('0'+n.getDate()).slice(-2)}
function notifOn(){try{return localStorage.getItem('bh_notif')!=='0'}catch(e){return true}}
function notices(){
  var dd=new Date().getDate(), iso=todayIso(), o={over:[],soon:[],notes:[]};
  if(!isLimited())T.forEach(function(t){
    var pd=t.pday||5, c=rec(t,CUR), old=t.prev+ledDebt(t,CUR-1), left, k;
    if(old>0) o.over.push({t:t,sum:old,txt:'долг за прошлые месяцы'});
    if(c&&c.due>c.paid){ left=c.due-c.paid;
      if(dd>pd){k=dd-pd; o.over.push({t:t,sum:left,txt:mLow(CUR)+': просрочка '+k+' '+plural(k,'день','дня','дней')});}
      else if(pd-dd<=3){k=pd-dd; o.soon.push({t:t,sum:left,txt:k?'срок оплаты через '+k+' '+plural(k,'день','дня','дней'):'срок оплаты сегодня'});}
    }
  });
  S.notes.forEach(function(n){if(!n.done&&n.date&&n.date<=iso)o.notes.push(n)});
  o.n=o.over.length+o.soon.length+o.notes.length; return o;
}
function notifSheet(){
  var o=notices(), on=notifOn(), h=shHead('Задачи и напоминания','');
  var row=function(x){return '<button class="fl-row" data-act="open-t" data-id="'+x.t.id+'"><span class="who"><b>'+esc(x.t.n)+'</b><span>'+x.txt+'</span></span><span class="amt">'+rub(x.sum)+'</span>'+CHEV+'</button>'};
  if(o.over.length){h+='<div class="sec"><div class="lbl" style="color:var(--debt)">Просрочено</div><div class="fl-list">'; o.over.forEach(function(x){h+=row(x)}); h+='</div></div>';}
  if(o.soon.length){h+='<div class="sec"><div class="lbl">Скоро срок оплаты</div><div class="fl-list">'; o.soon.forEach(function(x){h+=row(x)}); h+='</div></div>';}
  if(!isLimited()&&!o.over.length&&!o.soon.length) h+='<p class="hint">Просрочек и близких платежей нет</p>';
  h+='<div class="sec"><div class="lbl">Задачи</div>';
  var ns=S.notes.slice().sort(function(a,b){return (a.done-b.done)||((a.date||'9')<(b.date||'9')?-1:1)}),iso=todayIso();
  if(!ns.length)h+='<p class="hint">Задач пока нет</p>';
  ns.forEach(function(n){
    var id=esc(n.id);
    h+='<div class="note'+(n.done?' done':'')+'">'+(isManager()?'<input type="checkbox" id="nt_'+id+'" data-note="'+id+'"'+(n.done?' checked':'')+' aria-label="Выполнено">':'<span class="note-state" aria-label="'+(n.done?'Выполнено':'Открыто')+'">'+(n.done?'✓':'○')+'</span>')+
      '<label'+(isManager()?' for="nt_'+id+'"':'')+'><b>'+esc(n.text)+'</b>'+
      (n.to_manager?'<span>От собственника · управленцу</span>':'')+
      (n.date?'<span'+(!n.done&&n.date<=iso?' style="color:var(--debt)"':'')+'>Напоминание · '+esc(dLong(n.date))+'</span>':'')+'</label>'+
      (isManager()?'<button class="x sm" data-act="note-del" data-id="'+id+'" aria-label="Удалить задачу">×</button>':'')+'</div>';
  });
  if(isManager()||isOwner()){
    h+='<div class="field"><label for="ntText">'+(isOwner()?'Задача управленцу':'Новая задача')+'</label><input id="ntText" autocomplete="off" maxlength="2000" placeholder="Например, проверить лифт">'+
       '<p class="hint">Текст увидят все в «Обзоре». Не указывайте суммы и личные данные.</p></div><div class="inline" style="margin-top:8px"><div class="field"><label for="ntDate">Напомнить</label><input id="ntDate" type="date" min="'+iso+'"></div>'+
       '<button class="btn pri" data-act="note-add">'+(isOwner()?'Поставить':'Добавить')+'</button></div>';
  }
  h+='</div>';
  h+='<label class="check" style="margin-top:14px;border-top:1px solid var(--line)"><input type="checkbox" id="ntOn"'+(on?' checked':'')+'><span>Показывать напоминания на этом устройстве</span></label>';
  openSheet(h);
}
function createTask(b){
  var field=$('ntText'),date=$('ntDate'),tx=field.value.trim();
  if(!tx){field.focus();return}
  if(!date.reportValidity())return;
  if(isManager()){
    var item={id:'n'+(++S.seq),text:tx,date:date.value||null,done:false};
    if(isOwner())item.to_manager=true;
    S.notes.push(item);
    render();notifSheet();toast('Задача добавлена');return;
  }
  if(!isOwner()||b.disabled)return;
  var generation=accountGeneration;
  b.disabled=true;
  rpc('bh_create_task',{p_token:S.token,p_text:tx,p_date:date.value||null}).then(function(r){
    if(generation!==accountGeneration||!isOwner())return;
    if(!r.ok){
      if(r.err==='forbidden'||r.err==='auth')return returnOverview('Доступ изменился');
      b.disabled=false;toast('Проверьте текст и дату задачи');return;
    }
    return loadState().then(function(ok){
      if(!ok||generation!==accountGeneration||!isOwner())return;
      if(b.isConnected)notifSheet();
      toast('Задача поставлена управленцу');
    });
  }).catch(function(){
    if(generation!==accountGeneration)return;
    b.disabled=false;toast('Нет подтверждения. Проверьте список задач.');
  });
}

/* ================= РАСХОДЫ ================= */
function renderExpenses(){
  var m=S.em, list=S.expenses.filter(function(e){return e.m===m}), all=0, byCat={};
  list.forEach(function(e){all+=e.sum;byCat[e.cat]=(byCat[e.cat]||0)+e.sum});
  var h='<div class="head"><div><h1 class="h1">Расходы</h1></div><div class="mstep"><button class="arr" data-act="em" data-id="-1" aria-label="Предыдущий месяц"'+(m<=MINM?' disabled':'')+'>‹</button><b>'+mName(m)+'</b><button class="arr" data-act="em" data-id="1" aria-label="Следующий месяц"'+(m===CUR?' disabled':'')+'>›</button></div></div><div class="stack">';
  h+='<div class="seg" role="tablist" aria-label="Вид"><button role="tab" data-act="etab" data-id="exp" aria-selected="'+(S.etab==='exp')+'">Расходы · '+fmt(all)+'</button><button role="tab" data-act="etab" data-id="util" aria-selected="'+(S.etab==='util')+'">Коммуналка</button></div>';
  if(S.etab==='exp'){
    if(isManager()) h+='<button class="btn pri wide" data-act="exp-new">Записать расход</button>';
    h+='<div class="chips"><button class="chip" data-act="ecat" data-id="all" aria-pressed="'+(S.ecat==='all')+'">Все<small>'+fmt(all)+'</small></button>';
    CATS.forEach(function(c){if(byCat[c.k])h+='<button class="chip" data-act="ecat" data-id="'+c.k+'" aria-pressed="'+(S.ecat===c.k)+'">'+c.n+'<small>'+fmt(byCat[c.k])+'</small></button>'});
    h+='</div>';
    var show=list.filter(function(e){return S.ecat==='all'||e.cat===S.ecat}).sort(function(a,b){return a.d<b.d?1:a.d>b.d?-1:0});
    h+='<div class="rows">';
    if(!show.length) h+='<div class="empty">Записей нет.</div>';
    show.forEach(function(e){h+='<div class="row"><button class="rmain" data-act="'+(isManager()?'exp-edit':'exp-view')+'" data-id="'+e.id+'"><span class="tx"><b>'+esc(e.what)+exTag(e.ex)+'</b><span class="s">'+dShort(e.d)+' · '+catName(e.cat)+(e.rec?' · каждый месяц':'')+'</span></span></button><div class="ract"><span class="amt">'+rub(e.sum)+'</span></div></div>'});
    h+='</div>';
  } else {
    var us=S.utils.filter(function(u){return u.m===m});
    if(isManager()&&m===CUR) h+='<button class="btn pri wide" data-act="calc">Посчитать счёт</button>';
    if(!us.length) h+='<div class="rows"><div class="empty">'+(m===CUR?'Счетов пока нет':'Счетов нет')+'</div></div>';
    us.forEach(function(u){
      var iss=0,got=0; u.rows.forEach(function(x){iss+=x.sum;if(x.paid)got+=x.sum});
      h+='<section class="card"><div class="card-h"><h2>'+esc(u.svc)+exTag(u.ex)+'</h2><span class="side">счёт '+rub(u.total)+'</span></div><p class="hint" style="margin:-6px 0 6px">'+esc(u.how)+' · получено '+fmt(got)+' из '+fmt(iss)+'</p>';
      u.rows.forEach(function(x){var t=tById(x.t);
        h+='<div class="row"><button class="rmain" data-act="open-t" data-id="'+t.id+'"><span class="tx"><b>'+esc(t.n)+'</b><span class="s">'+t.a+' м²</span></span></button><div class="ract">'+(!isManager()?'<span class="pill '+(x.paid?'ok':'debt')+'">'+(x.paid?'✓ ':'К оплате ')+fmt(x.sum)+'</span>':x.paid?'<button class="pill ok" data-act="upay" data-id="'+u.id+'|'+t.id+'" aria-label="Отменить оплату: '+esc(t.n)+'">✓ '+fmt(x.sum)+'</button>':'<button class="btn pri sm" data-act="upay" data-id="'+u.id+'|'+t.id+'">Получил '+fmt(x.sum)+'</button>')+'</div></div>';
      });
      if(u.owner>0) h+='<div class="row"><div class="rmain"><span class="tx"><b>Собственник</b><span class="s">пустующие и общие площади · записано в расходы</span></span></div><div class="ract"><span class="amt">'+rub(u.owner)+'</span></div></div>';
      h+='</section>';
    });
  }
  h+='</div>';
  $('view').innerHTML=h;
}
function viewExpense(id){
  if(!isOwner())return;
  var e=S.expenses.filter(function(x){return x.id===id})[0];
  if(!e)return;
  openSheet(shHead('Расход',dLong(e.d))+
    '<div class="bal"><div class="lbl">'+esc(catName(e.cat))+'</div><div class="big">'+rub(e.sum)+'</div></div>'+
    '<div class="sec"><div class="lbl">Описание</div><p>'+esc(e.what)+'</p></div>'+
    '<div class="kv"><span>Повторение</span><b>'+(e.rec?'Каждый месяц':'Разовый расход')+'</b></div>'+
    '<div class="btn-row"><button class="btn pri" data-act="close">Готово</button></div>');
}
function expSheet(id){
  var e=null, m=S.em; if(id) e=S.expenses.filter(function(x){return x.id===id})[0];
  S.form={id:id||null,cat:e?e.cat:(S.ecat!=='all'?S.ecat:'repair')};
  var h=shHead(e?'Расход':'Новый расход',e?'Можно поправить или удалить':'Запись попадёт в расходы: '+mName(m).toLowerCase());
  h+='<div class="two"><div class="field"><label for="expSum">Сумма, ₽</label><input id="expSum" inputmode="numeric" autocomplete="off" value="'+(e?e.sum:'')+'" placeholder="0"'+(e?'':' data-autofocus')+'></div><div class="field"><label for="expDate">Дата</label><input id="expDate" type="date" min="'+mKey(m)+'-01" max="'+mKey(m)+'-'+mDays(m)+'" value="'+(e?e.d:mKey(m)+'-'+mDays(m))+'"></div></div>';
  h+='<div class="field"><label for="expWhat">Что сделали или купили</label><input id="expWhat" autocomplete="off" maxlength="80" value="'+(e?esc(e.what):'')+'" placeholder="например, замена смесителя на 3 этаже"></div>';
  h+='<div class="field"><span id="expCatL">Категория</span><div class="chips" id="expCats" role="group" aria-labelledby="expCatL"></div><p class="hint" id="expCatHint"></p></div>';
  h+='<label class="check" style="border-top:0;margin-top:8px"><input type="checkbox" id="expRec"'+(e&&e.rec?' checked':'')+'><span>Повторять каждый месяц<br><em style="white-space:normal">зарплата, интернет, обслуживание лифта — появится сама 1-го числа</em></span></label>';
  h+='<p class="err" id="expErr" hidden></p><div class="btn-row"><button class="btn pri" data-act="exp-save">'+(e?'Сохранить':'Записать расход')+'</button></div>';
  if(e) h+='<div class="btn-row" id="expDel"><button class="btn danger" data-act="exp-del">Удалить запись</button></div>';
  openSheet(h); drawExpCats();
}
function drawExpCats(){
  var h=''; CATS.forEach(function(c){h+='<button type="button" class="chip" data-act="form-cat" data-id="'+c.k+'" aria-pressed="'+(S.form.cat===c.k)+'">'+c.n+'</button>'});
  $('expCats').innerHTML=h;
  var c=CATS.filter(function(x){return x.k===S.form.cat})[0]; $('expCatHint').textContent=c&&c.h?'Сюда: '+c.h+'.':'';
}
function saveExp(){
  var sum=Math.round(num($('expSum').value)), what=$('expWhat').value.trim(), err=$('expErr');
  if(sum<=0){err.textContent='Укажите сумму больше нуля.';err.hidden=false;$('expSum').focus();return}
  if(!what){err.textContent='Напишите в двух словах, на что потратили — по этой строке вы потом найдёте запись.';err.hidden=false;$('expWhat').focus();return}
  var d=$('expDate').value||(mKey(S.em)+'-'+mDays(S.em)), rec=$('expRec').checked, isNew=!S.form.id;
  if(isNew) S.expenses.push({id:'e'+(++S.seq),m:S.em,d:d,cat:S.form.cat,what:what,sum:sum,rec:rec});
  else { var e=S.expenses.filter(function(x){return x.id===S.form.id})[0]; e.sum=sum;e.what=what;e.d=d;e.rec=rec;e.cat=S.form.cat;e.ex=false; }
  closeSheet(); S.etab='exp'; S.ecat='all'; render(); toast(isNew?'Расход записан: '+rub(sum):'Запись обновлена');
}
/* калькулятор коммуналки */
var SVC={heat:'Отопление и газ',wash:'Мойка здания',meter:'Электричество по счётчику'};
function calcSheet(){
  if(!S.calc) S.calc={svc:'heat',total:0,base:1500,off:{},incVac:true,tid:(T.filter(act)[0]||{}).id,prev:0,cur:0,tariff:0};
  var c=S.calc, h=shHead('Счёт за коммуналку','');
  h+='<div class="chips" role="group" aria-label="Услуга">'; ['heat','wash','meter'].forEach(function(k){h+='<button class="chip" data-act="calc-svc" data-id="'+k+'" aria-pressed="'+(c.svc===k)+'">'+SVC[k]+'</button>'}); h+='</div>';
  if(c.svc==='meter'){
    h+='<div class="field"><label for="calcTenant">Арендатор со своим счётчиком</label><select id="calcTenant">'; T.filter(act).forEach(function(t){h+='<option value="'+t.id+'"'+(c.tid===t.id?' selected':'')+'>'+esc(t.n)+'</option>'});
    h+='</select></div><div class="two"><div class="field"><label for="calcPrev">Было, кВт·ч</label><input id="calcPrev" inputmode="decimal" value="'+c.prev+'"></div><div class="field"><label for="calcCur">Стало, кВт·ч</label><input id="calcCur" inputmode="decimal" value="'+c.cur+'"></div></div><div class="field"><label for="calcTariff">Тариф, ₽ за кВт·ч</label><input id="calcTariff" inputmode="decimal" value="'+String(c.tariff).replace('.',',')+'"></div>';
  } else {
    h+='<div class="'+(c.svc==='wash'?'two':'')+'"><div class="field"><label for="calcTotal">Сумма счёта, ₽</label><input id="calcTotal" inputmode="numeric" value="'+(c.total||'')+'" data-autofocus></div>'+(c.svc==='wash'?'<div class="field"><label for="calcBase">Площадь здания, м²</label><input id="calcBase" inputmode="numeric" value="'+c.base+'"></div>':'')+'</div><div class="field"><span>Кто участвует</span><div>';
    T.filter(act).forEach(function(t){h+='<label class="check"><input type="checkbox" id="cp_'+t.id+'" data-calc-t="'+t.id+'"'+(c.off[t.id]?'':' checked')+'><span>'+esc(t.n)+'</span><em>'+t.a+' м²</em></label>'});
    if(c.svc==='heat'&&vacArea()) h+='<label class="check"><input type="checkbox" id="cp_vac"'+(c.incVac?' checked':'')+'><span>Свободное помещение — доля собственника</span><em>'+vacArea()+' м²</em></label>';
    h+='</div></div>'+(c.svc==='heat'?'<p class="hint">Снимите галочку у тех, кто греется сам.</p>':'');
  }
  h+='<div class="prev" id="calcOut"></div><p class="err" id="calcErr" hidden></p><div class="btn-row"><button class="btn pri" data-act="calc-issue">Выставить арендаторам</button></div>';
  openSheet(h); drawCalc();
}
function calcRead(){
  var c=S.calc; if(!c) return;
  if(c.svc==='meter'){ c.tid=$('calcTenant').value; c.prev=num($('calcPrev').value); c.cur=num($('calcCur').value); c.tariff=num($('calcTariff').value); }
  else {
    c.total=Math.round(num($('calcTotal').value)); if($('calcBase')) c.base=Math.round(num($('calcBase').value));
    c.off={}; var b=$('sheet').querySelectorAll('[data-calc-t]'); for(var i=0;i<b.length;i++) if(!b[i].checked) c.off[b[i].getAttribute('data-calc-t')]=true;
    if($('cp_vac')) c.incVac=$('cp_vac').checked;
  }
}
function calcCompute(){
  var c=S.calc, res={rows:[],owner:0,total:0,how:'',warn:''};
  if(c.svc==='meter'){
    var used=Math.max(0,c.cur-c.prev), sum=Math.round(used*c.tariff);
    res.rows=[{t:c.tid,sum:sum}]; res.total=sum; res.how=fmt(used)+' кВт·ч × '+String(c.tariff).replace('.',',')+' ₽';
    if(c.cur<c.prev) res.warn='Показание «стало» меньше, чем «было» — проверьте цифры.'; return res;
  }
  var parts=T.filter(function(t){return act(t)&&!c.off[t.id]}), pa=parts.reduce(function(a,t){return a+t.a},0), base, s=0;
  res.total=c.total;
  if(c.svc==='heat'){
    base=pa+(c.incVac?vacArea():0); if(!base) return res;
    parts.forEach(function(t){var x=Math.round(t.a/base*c.total);s+=x;res.rows.push({t:t.id,sum:x})});
    if(c.incVac&&vacArea()) res.owner=c.total-s; else if(res.rows.length){res.rows.slice().sort(function(a,b){return b.sum-a.sum})[0].sum+=c.total-s}
    res.how='по площади участников '+fmt(base)+' м²';
  } else {
    base=c.base; if(!base) return res;
    if(base<pa) res.warn='Площадь здания меньше суммы площадей арендаторов ('+fmt(pa)+' м²) — проверьте.';
    parts.forEach(function(t){var x=Math.round(t.a/base*c.total);s+=x;res.rows.push({t:t.id,sum:x})});
    res.owner=Math.max(0,c.total-s); res.how='по площади здания '+fmt(base)+' м² · '+String(Math.round(c.total/base*100)/100).replace('.',',')+' ₽ за м²';
  }
  return res;
}
function drawCalc(){
  var res=calcCompute(), h='';
  res.rows.forEach(function(x){h+='<div class="p-row"><span>'+esc(tById(x.t).n)+'</span><b>'+rub(x.sum)+'</b></div>'});
  if(res.owner>0) h+='<div class="p-row own"><span>Собственник → в расходы</span><b>'+rub(res.owner)+'</b></div>';
  if(!res.rows.length) h='<div class="p-row"><span>Отметьте хотя бы одного участника</span><b></b></div>'; else h+='<div class="p-row tot"><span>Итого · '+esc(res.how)+'</span><b>'+rub(res.total)+'</b></div>';
  $('calcOut').innerHTML=h; var e=$('calcErr'); e.textContent=res.warn; e.hidden=!res.warn;
}
function calcIssue(){
  calcRead(); var c=S.calc, res=calcCompute(), e=$('calcErr');
  if(res.total<=0||!res.rows.length){e.textContent=c.svc==='meter'?'Проверьте показания и тариф — сумма получилась нулевой.':'Впишите сумму счёта и отметьте участников.';e.hidden=false;return}
  S.utils.push({id:'u'+(++S.seq),m:CUR,svc:SVC[c.svc],total:res.total,how:res.how,owner:res.owner,rows:res.rows.map(function(x){return {t:x.t,sum:x.sum,paid:false}})});
  if(res.owner>0) S.expenses.push({id:'e'+(++S.seq),m:CUR,d:mKey(CUR)+'-'+mDays(CUR),cat:'util',what:SVC[c.svc]+' · доля собственника',sum:res.owner});
  var n=res.rows.length; closeSheet(); S.view='raskhody'; S.em=CUR; S.etab='util'; render(); toast('Счёт выставлен: '+n+' '+plural(n,'арендатор','арендатора','арендаторов'));
}



/* ================= ОТЧЁТ ================= */
function capRent(i){var p=planM(i),f=factM(i);return mName(i)+': получено '+fmt(f)+' из '+fmt(p)+' ₽ · '+(p?Math.round(f/p*100):0)+'%'}
function capDebt(i){return mName(i)+': долг '+rub(debtM(i))}
function renderReport(){
  var lo=minAll(), end=S.rp?Math.max(lo,Math.min(CUR,S.reportEnd)):CUR, n=S.rp||(CUR-lo+1), from=Math.max(lo,end-n+1), w0=end-11, i, plan=0, fact=0, exp=0, l=live();
  for(i=from;i<=end;i++){plan+=planM(i);fact+=factM(i);exp+=expM(i)}
  var res=fact-exp, pct=plan?Math.round(fact/plan*100):0, dEnd=debtM(end);
  var per=from===end?mName(end):(mShort(from)+' '+mY(from)+' — '+mShort(end)+' '+mY(end));
  var h='<div class="head"><div><h1 class="h1">Отчёт</h1><p>'+per+'</p></div><div class="chips" role="group" aria-label="Период">';
  [[1,'Месяц'],[3,'3 месяца'],[6,'Полгода'],[12,'Год'],[0,'Всё время']].forEach(function(p){h+='<button class="chip" data-act="rp" data-id="'+p[0]+'" aria-pressed="'+(S.rp===p[0])+'">'+p[1]+'</button>'});
  h+='</div></div>'+(S.rp?'<div style="display:flex;justify-content:flex-end;margin-bottom:12px">'+mStep('report-month',end,lo,CUR)+'</div>':'')+'<div class="stack">';
  h+='<dl class="kpis"><div class="kpi"><dt>Начислено аренды</dt><dd>'+rub(plan)+'</dd></div><div class="kpi"><dt>Получено</dt><dd>'+rub(fact)+'<small>собираемость '+pct+'%</small></dd></div><div class="kpi"><dt>Расходы</dt><dd>'+rub(exp)+'</dd></div><div class="kpi"><dt>Результат</dt><dd class="'+(res<0?'neg':'pos')+'">'+rub(res)+'</dd></div><div class="kpi"><dt>Долг на конец периода</dt><dd class="'+(dEnd?'neg':'')+'">'+rub(dEnd)+'</dd></div><div class="kpi"><dt>Занято сейчас</dt><dd>'+fmt(l.leased)+' м²<small>свободно '+l.vac+' м²</small></dd></div></dl>';
  h+='<div class="cols">';
  var mx=1; for(i=w0;i<=end;i++) mx=Math.max(mx,planM(i));
  h+='<section class="card"><div class="card-h"><h2>Аренда по месяцам</h2></div><p class="capline" id="capRent">'+capRent(end)+'</p><div class="bars">';
  for(i=w0;i<=end;i++){var p=planM(i), f=Math.min(factM(i),p);
    h+='<button class="bar-c'+(i<from?' off':'')+'" data-cap="'+esc(capRent(i))+'" data-cap-for="capRent" aria-label="'+esc(capRent(i))+'"><span class="bar-t" style="height:'+Math.round(p/mx*100)+'%"><i style="height:'+(p?Math.round(f/p*100):0)+'%"></i></span></button>';}
  h+='</div><div class="bar-x" aria-hidden="true">'; for(i=w0;i<=end;i++) h+='<span>'+mShort(i)+'</span>'; h+='</div><div class="keys"><span><i></i>получено</span><span><i class="t"></i>начислено</span></div></section>';
  var W=300,H=104,x0=8,x1=292,yb=80,mxD=1,pts=[]; for(i=w0;i<=end;i++) mxD=Math.max(mxD,debtM(i));
  for(i=0;i<12;i++) pts.push([x0+(x1-x0)*i/11, yb-debtM(w0+i)/mxD*62]);
  var line=pts.map(function(p,k){return (k?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)}).join(' ');
  h+='<section class="card"><div class="card-h"><h2>Долг арендаторов</h2></div><p class="capline" id="capDebt">'+capDebt(end)+'</p><svg class="trend" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Долг по месяцам">';
  h+='<line class="gx" x1="'+x0+'" y1="'+yb+'" x2="'+x1+'" y2="'+yb+'"/><line class="gx" x1="'+x0+'" y1="18" x2="'+x1+'" y2="18" stroke-dasharray="2 3"/><path class="ar" d="'+line+' L'+x1+' '+yb+' L'+x0+' '+yb+' Z"/><path class="ln" d="'+line+'"/><circle class="dot" cx="'+pts[11][0]+'" cy="'+pts[11][1].toFixed(1)+'" r="4.2"/>';
  [0,4,8,11].forEach(function(k){h+='<text x="'+pts[k][0].toFixed(1)+'" y="'+(yb+13)+'" text-anchor="'+(k===0?'start':k===11?'end':'middle')+'">'+mShort(w0+k)+'</text>'});
  for(i=0;i<12;i++) h+='<rect class="hit" tabindex="0" x="'+(pts[i][0]-12.9).toFixed(1)+'" y="6" width="25.8" height="'+(yb-6)+'" data-cap="'+esc(capDebt(w0+i))+'" data-cap-for="capDebt" aria-label="'+esc(capDebt(w0+i))+'"/>';
  h+='</svg><div class="fl-list" style="margin-top:6px">';
  var reportDebt=function(t){var d=t.prev+ledDebt(t,end);S.utils.forEach(function(u){if(u.m<=end)u.rows.forEach(function(r){if(r.t===t.id&&!r.paid)d+=r.sum})});return d};
  var reportMonths=function(t){return Object.keys(t.led).filter(function(k){return +k<=end&&t.led[k].due>t.led[k].paid}).length};
  var ds=T.filter(function(t){return reportDebt(t)>0}).sort(function(a,b){return reportDebt(b)-reportDebt(a)});
  if(!ds.length) h+='<p class="hint">Должников нет</p>';
  ds.forEach(function(t){h+='<button class="fl-row" data-act="open-t" data-id="'+t.id+'"><span class="who"><b>'+esc(t.n)+'</b><span>'+(reportMonths(t)?reportMonths(t)+' '+plural(reportMonths(t),'месяц','месяца','месяцев')+' без оплаты':'долг')+'</span></span><span class="amt" style="color:var(--debt)">'+rub(reportDebt(t))+'</span>'+CHEV+'</button>'});
  h+='</div></section>';
  var byCat={}, mc=1; S.expenses.forEach(function(e){if(e.m>=from&&e.m<=end)byCat[e.cat]=(byCat[e.cat]||0)+e.sum});
  var cl=CATS.filter(function(c){return byCat[c.k]>0}).sort(function(a,b){return byCat[b.k]-byCat[a.k]}); cl.forEach(function(c){mc=Math.max(mc,byCat[c.k])});
  h+='<section class="card"><div class="card-h"><h2>Расходы по типам</h2><span class="side">'+rub(exp)+'</span></div>';
  if(!cl.length) h+='<p class="hint" style="margin-top:0">Расходов нет</p>';
  cl.forEach(function(c){h+='<div class="cat-row"><span class="cat-top"><span>'+c.n+'</span><b>'+rub(byCat[c.k])+' · '+Math.round(byCat[c.k]/exp*100)+'%</b></span><span class="hbar"><i style="width:'+Math.max(2,Math.round(byCat[c.k]/mc*100))+'%"></i></span></div>'});
  h+='</section>';
  h+='<section class="card"><div class="card-h"><h2>Площади сейчас</h2><span class="side">'+Math.round(l.leased/l.total*100)+'% сдано</span></div>';
  FL.forEach(function(f){
    var zs=zonesOf(f);
    h+='<div class="occ"><span class="n">'+flNum(f)+'</span><span class="b" role="img" aria-label="'+esc(flName(f)+': '+zs.map(function(z){var i=zi(z);return i.n+' '+i.a+' м²'}).join(', '))+'">';
    zs.forEach(function(z){var i=zi(z);h+='<i class="'+i.st+'" style="flex:'+Math.max(1,i.a)+' 1 0" title="'+esc(i.n+' · '+i.a+' м²')+'"></i>'});
    h+='</span></div>';
  });
  h+='<div class="legend"><span><i style="background:var(--glass-2)"></i>сдано</span><span><i style="background:var(--debt-g2)"></i>долг</span><span><i class="v" style="background:var(--idle-soft)"></i>свободно</span></div></section>';
  h+='<section class="card span2"><div class="card-h"><h2>По месяцам</h2></div><div class="tbl-w"><table class="tbl"><thead><tr><th>Месяц</th><th>Начислено</th><th>Получено</th><th>%</th><th>Расходы</th><th>Результат</th><th>Долг на конец</th></tr></thead><tbody>';
  for(i=end;i>=from;i--){var a=planM(i),b=factM(i),e=expM(i); h+='<tr><td>'+mName(i)+'</td><td>'+fmt(a)+'</td><td>'+fmt(b)+'</td><td>'+(a?Math.round(b/a*100):0)+'</td><td>'+fmt(e)+'</td><td>'+fmt(b-e)+'</td><td>'+fmt(debtM(i))+'</td></tr>';}
  h+='</tbody>'+(from<end?'<tfoot><tr><td>Итого</td><td>'+fmt(plan)+'</td><td>'+fmt(fact)+'</td><td>'+pct+'</td><td>'+fmt(exp)+'</td><td>'+fmt(res)+'</td><td>'+fmt(dEnd)+'</td></tr></tfoot>':'')+'</table></div></section>';
  h+='</div></div>';
  $('view').innerHTML=h;
}

/* ================= сервер: вход, сохранение, пароль на изменения ================= */
/* В хранилище браузера попадает только базовая сессия. Доступ к приватным
   данным выдаётся сервером на время и действует в одной вкладке. */
var roleNames={manager:'Управленец',owner:'Собственник',founder:'Учредитель'};
var roleDetails={
  manager:'Ведение учёта, работа с задачами и резервные копии.',
  owner:'Все данные учёта для чтения. Можно ставить задачи управленцу.',
  founder:'Статусы оплаты и долги без сумм, ставок и финансовых отчётов.'
};
var privateToken=null, monotonicEnd=0, lockT=null, overviewData=null;
var SY={rev:0,last:'',timer:null,busy:false}, accountGeneration=0, loadNumber=0;
function remaining(){return Math.min(S.unlock-Date.now(),monotonicEnd-performance.now())}
function isPrivate(){return !!privateToken&&remaining()>0}
function isManager(){return isPrivate()&&S.role==='manager'}
function isOwner(){return isPrivate()&&(S.role==='owner'||S.accessRole==='manager_owner')}
function isLimited(){return !isManager()&&!isOwner()}
function hasStatuses(){return isPrivate()&&S.role==='founder'}
function canVisit(v){return v==='zdanie'||v==='arendatory'||(!isLimited()&&(v==='raskhody'||v==='otchet'))}
function rpc(fn,args){
  if(!CFG.url||!CFG.key)return Promise.reject(new Error('cfg'));
  var elevated=['bh_load','bh_save','bh_users_list','bh_account_save','bh_account_invite','bh_user_del','bh_create_task'].indexOf(fn)>=0;
  if(elevated){
    if(privateToken&&!isPrivate())return Promise.reject(new Error('expired'));
    args.p_token=privateToken||S.token;
  }
  return fetch(CFG.url+'/rest/v1/rpc/'+fn,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',keepalive:fn==='bh_logout',headers:{apikey:CFG.key,Authorization:'Bearer '+CFG.key,'Content-Type':'application/json'},body:JSON.stringify(args)}).then(function(r){
    if(!r.ok)throw new Error('http '+r.status);
    if(fn==='bh_logout')return;
    return r.json();
  });
}
function revoke(t){if(t)rpc('bh_logout',{p_token:t}).catch(function(){})}
function setSync(t){var e=$('sync');if(e)e.textContent=t}
function dirty(){return S.ready&&!!SY.rev&&S.role==='manager'&&!!privateToken&&JSON.stringify(snapshot())!==SY.last}
function queueSave(){
  if(!isManager()||!dirty())return;
  clearTimeout(SY.timer);setSync('сохраняю…');
  SY.timer=setTimeout(doSave,remaining()<6000?0:350);
}
function doSave(){
  if(!isManager()||!dirty())return;
  if(SY.busy){SY.timer=setTimeout(doSave,300);return}
  var snap=snapshot(),js=JSON.stringify(snap),generation=accountGeneration;
  SY.busy=true;
  rpc('bh_save',{p_token:S.token,p_rev:SY.rev,p_data:snap}).then(function(r){
    if(generation!==accountGeneration)return;
    SY.busy=false;
    if(r.ok){SY.rev=r.rev;SY.last=js;setSync('');if(dirty())queueSave()}
    else if(r.err==='conflict'){toast('Данные изменились. Проверьте последнюю правку после обновления.');closeSheet();loadState()}
    else returnOverview('Изменения не сохранены. Проверьте доступ.');
  }).catch(function(){
    if(generation!==accountGeneration)return;
    SY.busy=false;setSync('нет связи');clearTimeout(SY.timer);SY.timer=setTimeout(doSave,remaining()<6000?1000:5000);
  });
}
function validLedger(r){
  var d=r&&r.data;
  return !!(d&&Number.isSafeInteger(r.rev)&&r.rev>0&&Array.isArray(d.T)&&Array.isArray(d.ZL)
    &&Array.isArray(d.expenses)&&Array.isArray(d.notes)&&Array.isArray(d.utils)&&d.gen&&typeof d.gen==='object');
}
function validView(r){
  if(!r||!r.ok||!Object.hasOwn(roleNames,r.role)||r.mode!==(privateToken?'private':'overview'))return false;
  if(privateToken){
    if(!isPrivate()||r.role!==S.role||!(r.seconds_left>0))return false;
    if(r.role!=='founder')return validLedger(r);
  }
  var d=r.data;
  return !!(d&&Number.isSafeInteger(r.rev)&&r.rev>0&&Array.isArray(d.T)&&Array.isArray(d.ZL)&&Array.isArray(d.notes)
    &&Object.keys(d).every(function(k){return ['T','ZL','notes'].includes(k)})
    &&d.T.every(function(t){return Object.keys(t).every(function(k){
      return ['n','id','a'].includes(k)||(privateToken&&['st','utilDebt'].includes(k));
    })}));
}
function putView(r){
  S.role=r.role;S.isSuper=r.is_super===true;S.accessRole=r.access_role||r.role;S.canChange=r.can_change_password===true;
  if(r.phone&&/^[0-9]{10}$/.test(r.phone))S.phone=r.phone;
  if(!privateToken)overviewData=JSON.stringify(r);
  applyData(r.data);SY.rev=r.rev;
  SY.last=isManager()?JSON.stringify(snapshot()):'';
  // Собственник видит те же начисления, в базу их записывает только управленец.
  if(!isLimited())ensureMonths();
  S.ready=true;S.emptyLedger=false;S.loadErr=false;
}
function loadState(soft){
  var generation=accountGeneration,n=++loadNumber,rev=SY.rev;
  if(!soft){S.loadErr=false;S.emptyLedger=false}
  return rpc('bh_load',{p_token:S.token}).then(function(r){
    if(generation!==accountGeneration||n!==loadNumber)return;
    if(!r||!r.ok){
      if(privateToken)returnOverview('Приватный доступ завершён');
      else logout();
      return;
    }
    if(!validView(r)){
      if(privateToken){returnOverview('Не удалось подтвердить доступ');return}
      clearTimeout(SY.timer);S.ready=false;S.emptyLedger=true;S.loadErr=true;render();return;
    }
    if(soft&&(rev!==SY.rev||SY.busy||dirty()||zdrag||!$('sheetWrap').hidden||!$('pwWrap').hidden))return;
    if(soft&&S.ready&&r.rev===SY.rev&&r.role===S.role&&(r.access_role||r.role)===S.accessRole&&S.isSuper===(r.is_super===true)&&S.phone===r.phone)return true;
    var first=!S.ready;
    putView(r);render();
    if(first&&!privateToken&&notifOn()){var k=notices().n;if(k)toast(k+' '+plural(k,'напоминание','напоминания','напоминаний')+' · Задачи')}
    return true;
  }).catch(function(){
    if(generation!==accountGeneration||n!==loadNumber||soft)return;
    if(privateToken){returnOverview('Нет связи. Приватный режим закрыт.');return}
    S.ready=false;S.loadErr=true;render();
  });
}
function resetScreen(){
  accountGeneration++;clearTimeout(SY.timer);clearTimeout(lockT);clearTimeout(B.lp);
  SY={rev:0,last:'',busy:false,timer:null};
  privateToken=null;S.unlock=monotonicEnd=0;
  S.ready=S.loadErr=S.emptyLedger=S.edit=false;
  S.floor=S.sel=S.vsel=S.esel=S.calc=S.form=S.sheetT=zdrag=B.drag=null;
  S.tf=S.ecat='all';S.tm=S.em=S.rw=CUR;S.rp=6;S.reportEnd=CUR;S.etab='exp';S.users=[];S.isSuper=false;S.accessRole=null;S.view='zdanie';
  applyData({});lastFocus=null;closeSheet();closePassword();
  $('toast').hidden=true;$('toast').textContent='';$('who').textContent='';
  $('view').textContent='';$('lockbar').textContent='';$('lockbar').hidden=true;
  arClear();AR.colors=true;
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  window.scrollTo(0,0);
}
function returnOverview(message,leaving){
  var child=privateToken;
  if(!child)return;
  var unconfirmed=SY.busy||dirty();
  resetScreen();revoke(child);
  if(overviewData)putView(JSON.parse(overviewData));
  if(leaving)return;
  render();loadState(S.ready);
  if(unconfirmed)toast('Последние изменения не подтверждены. Проверьте их после входа.');
  else if(message)toast(message);
}
function logout(){
  var tk=S.token;overviewData=null;S.token=S.user=S.phone=S.role=null;S.canChange=false;
  resetScreen();
  try{localStorage.removeItem('bh_tok');localStorage.removeItem('bh_user');localStorage.removeItem('bh_ph')}catch(e){}
  revoke(tk);render();
}
function expireIfNeeded(){
  if(privateToken&&!isPrivate()){returnOverview('Время вышло. Включён обзор.');return true}
  return false;
}
function accessTick(){
  clearTimeout(lockT);
  if(!privateToken||expireIfNeeded())return;
  var left=remaining(),seconds=Math.max(0,Math.ceil(left/1000)),clock=$('accessClock');
  if(clock){
    clock.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
    clock.classList.toggle('ending',seconds<=60);
  }
  lockT=setTimeout(accessTick,Math.min(1000,Math.max(1,left)));
}
function lockBar(){
  var e=$('lockbar');e.hidden=!(S.token&&S.ready);
  if(e.hidden)return;
  var active=isPrivate();
  e.dataset.mode=active?'private':'overview';
  var icon='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">'+
    (active?'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>':'<path d="M2 12C6 3 18 3 22 12 18 21 6 21 2 12Z"/><circle cx="12" cy="12" r="3"/>')+'</svg>';
  e.innerHTML='<div class="access-in"><div class="access-label">'+icon+'<b>'+(active?'Приватный режим':'Обзор')+'</b><span class="access-role">'+(S.isSuper?'Суперучётка':roleLabel(S.accessRole))+'</span></div>'+
    (active?'<time id="accessClock" role="timer" aria-label="Осталось времени"></time><button data-act="lock">В обзор</button>':'<button data-act="private-open">Приватный режим</button>')+'</div>';
  accessTick();
}
function closePassword(){
  $('pwWrap').hidden=true;$('pwWrap').textContent='';
  document.querySelectorAll('.mast,.wrap,#lockbar').forEach(function(el){el.inert=false});
}
function askPass(){
  if(privateToken||!S.ready)return;
  var options='';
  for(var i=5;i<=30;i++)options+='<option value="'+i+'"'+(i===10?' selected':'')+'>'+i+' '+plural(i,'минута','минуты','минут')+'</option>';
  $('pwWrap').innerHTML='<form class="pw gut" id="pwForm" novalidate role="dialog" aria-modal="true" aria-labelledby="pwT">'+
    '<h3 id="pwT">Приватный режим</h3><p class="access-sub">'+(S.isSuper?'Суперучётка · ':'')+roleLabel(S.accessRole)+'</p><p class="hint">'+(S.isSuper?'Управление пользователями и ролями. ':'')+roleDetails[S.role]+'</p>'+
    '<div class="field"><label for="pwMinutes">Включить на</label><select id="pwMinutes">'+options+'</select></div>'+
    '<input autocomplete="username" type="text" hidden readonly value="'+esc(S.phone||'')+'">'+
    '<div class="field"><label for="pwPass">Пароль для входа</label><input id="pwPass" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false"></div>'+
    '<p class="hint">По таймеру или при перезагрузке откроется «Обзор».</p><p class="err" id="pwErr" role="alert" hidden></p>'+
    '<div class="btn-row"><button class="btn" type="button" data-act="pw-x">Отмена</button><button class="btn pri" type="submit" id="pwBtn">Открыть</button></div></form>';
  document.querySelectorAll('.mast,.wrap,#lockbar').forEach(function(el){el.inert=true});
  $('pwWrap').hidden=false;$('pwPass').focus();
}
function openPrivate(form){
  var pw=$('pwPass'),er=$('pwErr'),bt=$('pwBtn'),minutes=Number($('pwMinutes').value);
  if(privateToken||!S.ready||bt.disabled)return;
  function fail(msg){er.textContent=msg;er.hidden=false;bt.disabled=false;pw.select()}
  if(!pw.value)return fail('Введите пароль');
  if(!Number.isInteger(minutes)||minutes<5||minutes>30)return fail('Выберите от 5 до 30 минут');
  bt.disabled=true;er.hidden=true;
  var started=Date.now(),mono=performance.now();
  rpc('bh_open_private',{p_token:S.token,p_pass:pw.value,p_minutes:minutes}).then(function(r){
    if(!form.isConnected){if(r&&r.ok)revoke(r.token);return}
    if(!r||!r.ok){
      if(r&&r.err==='auth'){logout();return}
      return fail(r&&r.err==='locked'?'Слишком много попыток. Подождите 15 минут.':'Пароль не подходит');
    }
    var ms=Math.min(minutes*60,Number(r.seconds_left))*1000;
    if(!r.token||!(ms>0)||!Object.hasOwn(roleNames,r.role)){revoke(r.token);return fail('Не удалось подтвердить доступ')}
    var previous=S.view,floor=S.floor,sel=S.sel;
    resetScreen();S.view=previous;S.floor=floor;S.sel=sel;
    S.role=r.role;privateToken=r.token;S.unlock=started+ms;monotonicEnd=mono+ms;
    render();accessTick();loadState();
  }).catch(function(){if(form.isConnected)fail('Нет связи с сервером')});
}
function phoneDigits(v){var t=String(v), d=t.replace(/\D/g,''); if(/^\s*\+7/.test(t)) d=d.slice(1); else if(d.length!==10&&(d[0]==='7'||d[0]==='8')) d=d.slice(1); return d.slice(0,10)}
function fmtPhone(v){var d=phoneDigits(v); return '+7 '+d.slice(0,3)+(d.length>3?' '+d.slice(3,6):'')+(d.length>6?' '+d.slice(6,8):'')+(d.length>8?' '+d.slice(8,10):'')}
function renderLogin(){
  $('view').innerHTML='<div class="ar-entry"><div class="ar-photo" role="img" aria-label="Бахамберг · Главный фасад"></div><section class="card login"><div class="emb big" role="img" aria-label="Эмблема здания"></div><h1 class="h1">Вход</h1><p class="hint">Управление арендой · Бахамберг</p><form id="loginForm" novalidate><div class="field"><label for="lgPhone">Телефон</label><input id="lgPhone" type="tel" inputmode="numeric" autocomplete="tel" value="+7 " placeholder="+7 900 000 00 00" maxlength="16"></div><div class="field"><label for="lgPass">Пароль</label><input id="lgPass" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false"></div><p class="err" id="lgErr" hidden></p><div class="btn-row"><button class="btn pri" type="submit" id="lgBtn">Войти</button></div></form><button type="button" class="access-link" data-act="activate">Активировать по коду</button></section></div>';
}
/* Регистрация по индивидуальному приглашению и восстановление доступа. */
function activationPage(){
  if(S.token||($('lgBtn')&&$('lgBtn').disabled))return;
  var phone=$('lgPhone')?$('lgPhone').value:'+7 ';
  var login=document.querySelector('.ar-entry .login');
  if(!login)return;
  login.innerHTML='<h1 class="h1">Активация по коду</h1><p class="hint">Для первого входа или восстановления доступа. Получите одноразовый код у администратора Бахамберга.</p>'+
    '<form id="activateForm" novalidate>'+
    '<div class="field"><label for="acPhone">Телефон</label><input id="acPhone" type="tel" inputmode="tel" autocomplete="username" maxlength="20" value="'+esc(phone)+'"></div>'+
    '<div class="field"><label for="acCode">Одноразовый код</label><input id="acCode" autocomplete="one-time-code" autocapitalize="none" spellcheck="false" maxlength="100" placeholder="Вставьте код приглашения"></div>'+
    '<div class="field"><label for="acPass">Новый пароль</label><input type="password" id="acPass" autocomplete="new-password" aria-describedby="acHelp"><p class="hint" id="acHelp">От 15 символов. Подойдёт фраза из нескольких случайных слов.</p></div>'+
    '<div class="field"><label for="acAgain">Повторите пароль</label><input type="password" id="acAgain" autocomplete="new-password"></div>'+
    '<p class="err" role="alert" id="acErr" hidden></p><div class="btn-row"><button class="btn pri" type="submit" id="acBtn">Задать пароль</button></div>'+
    '<button class="access-link" type="button" data-act="back-login">Вернуться ко входу</button></form>';
  if(phoneDigits(phone).length===10)$('acCode').focus();else $('acPhone').focus();
}
function loginPage(phone){
  if(S.token)return;
  if(location.hash==='#activate')history.replaceState(null,'',location.pathname+location.search);
  renderLogin();
  $('lgPhone').value=fmtPhone(phone||'');
  if(phone&&phone.length===10)$('lgPass').focus();else $('lgPhone').focus();
}
function activate(form){
  if(S.token||!form.isConnected||$('acBtn').disabled)return;
  var phone=phoneDigits($('acPhone').value),code=$('acCode').value.trim(),pass=$('acPass').value;
  function wait(v){form.querySelectorAll('button,input').forEach(function(el){el.disabled=v})}
  function error(msg,id){
    if(!form.isConnected)return;
    wait(false);$('acErr').textContent=msg;$('acErr').hidden=false;
    if(id)$(id).focus();
  }
  if(phone.length!==10)return error('Введите номер полностью','acPhone');
  if(!code)return error('Введите код приглашения','acCode');
  if(pass!==pass.trim())return error('Уберите пробелы в начале и конце пароля','acPass');
  if(Array.from(pass).length<15)return error('Минимум 15 символов','acPass');
  if(new TextEncoder().encode(pass).length>72)return error('Пароль слишком длинный. Максимум 72 байта в UTF-8.','acPass');
  if(pass===code)return error('Придумайте отдельный пароль','acPass');
  if(pass!==$('acAgain').value)return error('Пароли не совпадают','acAgain');
  $('acErr').hidden=true;wait(true);
  rpc('bh_activate',{p_phone:phone,p_code:code,p_pass:pass}).then(function(r){
    if(!form.isConnected||S.token)return;
    if(!r||!r.ok){
      if(r&&r.err==='pass')return error('Проверьте новый пароль','acPass');
      return error('Проверьте номер и код. Код мог истечь или уже использован.','acCode');
    }
    form.reset();loginPage(phone);toast('Пароль установлен. Войдите с новым паролем.');
  }).catch(function(){error('Не удалось подтвердить активацию. Проверьте связь и попробуйте войти.')});
}

document.addEventListener('submit',function(ev){
  if(ev.target.id==='activateForm'){ev.preventDefault();activate(ev.target);return}
  if(ev.target.id==='pwForm'){ev.preventDefault();openPrivate(ev.target);return}
  if(ev.target.id!=='loginForm') return; ev.preventDefault();
  var d=phoneDigits($('lgPhone').value), pw2=$('lgPass').value.trim(), er2=$('lgErr'), bt2=$('lgBtn');
  var fail=function(m){er2.textContent=m;er2.hidden=false;bt2.disabled=false};
  if(d.length<10){fail('Введите номер полностью');$('lgPhone').focus();return}
  if(!pw2){fail('Введите пароль');$('lgPass').focus();return}
  bt2.disabled=true; er2.hidden=true;
  rpc('bh_login',{p_phone:d,p_pass:pw2}).then(function(r){
    if(!r.ok){fail(r.err==='locked'?'Слишком много попыток. Подождите 15 минут':'Номер или пароль не подходят');return}
    if(location.hash==='#activate')history.replaceState(null,'',location.pathname+location.search);
    S.token=r.token; S.phone=d; S.role=null; S.user='+7 '+d.slice(0,3)+' ··· ·· '+d.slice(8);
    try{localStorage.setItem('bh_tok',S.token);localStorage.setItem('bh_user',S.user);localStorage.setItem('bh_ph',d)}catch(e){}
    render(); loadState(); window.scrollTo(0,0);
  }).catch(function(e){fail(e&&e.message==='cfg'?'Сервер не настроен':'Нет связи с сервером. Проверьте интернет')});
});

/* ================= личный пароль и резервные копии ================= */
function fmtP(d){return '+7 '+d.slice(0,3)+' '+d.slice(3,6)+' '+d.slice(6,8)+' '+d.slice(8)}
/* Each signed-in person can change a password without sharing it with the manager. */
function accountKey(){
  if(!S.ready||!S.canChange)return '';
  return '<button type="button" data-act="my-password" class="bell account-key" aria-label="Сменить пароль" title="Сменить пароль"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="14.5" r="4.8"/><path d="M11 11l9-9m-3 3 3 3m-6 0 2 2"/></svg></button>';
}
function myPasswordSheet(){
  if(!S.canChange||!S.ready)return;
  function field(id,label,autofill){
    return '<div class="field"><label for="'+id+'">'+label+'</label><input type="password" id="'+id+'" autocomplete="'+autofill+'" autocapitalize="none" spellcheck="false" required></div>';
  }
  openSheet(shHead('Сменить пароль','')+
    '<form id="personalPwd" novalidate><input autocomplete="username" type="text" hidden readonly value="'+esc(S.phone||'')+'">'+
    field('oldSecret','Текущий пароль','current-password')+
    field('newSecret','Новый пароль','new-password')+
    '<p class="hint">Минимум 15 символов. Подойдёт фраза из нескольких случайных слов.</p>'+
    field('repeatSecret','Повторите новый пароль','new-password')+
    '<p class="hint">После смены пароля на других устройствах понадобится снова войти.</p>'+
    '<p class="err" role="alert" hidden id="personalError"></p>'+
    '<div class="btn-row"><button class="btn" type="button" data-act="close">Отмена</button><button type="submit" id="confirmSecret" class="btn pri">Сменить пароль</button></div></form>');
  var form=$('personalPwd'), message=$('personalError'), button=$('confirmSecret');
  form.addEventListener('submit',function(ev){
    ev.preventDefault();
    if(button.disabled||!S.ready||!S.canChange)return;
    var current=$('oldSecret').value,next=$('newSecret').value,token=S.token;
    function error(text,field){
      if(!form.isConnected)return;
      message.textContent=text;message.hidden=false;button.disabled=false;
      if(field)$(field).focus();
    }
    if(!current)return error('Введите текущий пароль','oldSecret');
    if(next!==next.trim())return error('Уберите пробелы в начале и конце пароля','newSecret');
    if(Array.from(next).length<15)return error('Введите минимум 15 символов','newSecret');
    if(new TextEncoder().encode(next).length>72)return error('Максимум 72 байта. Сократите фразу, например до 36 русских букв.','newSecret');
    if(current===next)return error('Выберите другой пароль','newSecret');
    if(next!==$('repeatSecret').value)return error('Новые пароли не совпадают','repeatSecret');
    message.hidden=true; button.disabled=true;
    rpc('bh_my_password',{p_token:token,p_current:current,p_new:next}).then(function(r){
      if(token!==S.token)return;
      if(r&&r.ok){
        form.reset(); if(form.isConnected)closeSheet();
        if(privateToken)returnOverview();
        toast('Пароль изменён. Другие устройства отключены.');return;
      }
      var msg={bad:'Текущий пароль не подходит',locked:'Слишком много попыток. Подождите 15 минут.',auth:'Сеанс истёк. Войдите заново.',pass:'Проверьте длину пароля',same:'Выберите другой пароль'};
      error(msg[r&&r.err]||'Не удалось изменить пароль');
    }).catch(function(){error('Не удалось подтвердить смену пароля. Проверьте подключение.')});
  });
}

/* Manual encrypted ledger export, read-only. Shared helpers are also embedded
   in the offline reader. Keep them standalone, with no application references. */
async function backupKey(passphrase, salt, usage){
  const bytes=new TextEncoder().encode(passphrase);
  let base;
  try {base=await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey'])}
  finally {bytes.fill(0)}
  return crypto.subtle.deriveKey(
    {name:'PBKDF2', hash:'SHA-256', iterations:600000, salt:salt}, base,
    {name:'AES-GCM',length:256}, false, [usage]);
}
function backupFile(blob,name){
  const link=document.createElement('a'), url=URL.createObjectURL(blob);
  link.href=url;link.download=name;
  document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function backupReader(){
  const get=id=>document.getElementById(id);
  const field=get('phrase'), status=get('status'), button=get('open');
  if(!window.crypto||!crypto.subtle){
    status.textContent='Откройте файл в современном браузере на компьютере.';
    button.disabled=true;return;
  }
  get('unlock').onsubmit=async function(e){
    e.preventDefault();
    if(button.disabled||!field.value)return;
    button.disabled=true;status.textContent='Проверяем пароль…';
    try{
      const bytes=Uint8Array.from(atob(get('archive').textContent),c=>c.charCodeAt(0));
      const key=backupKey(field.value,bytes.subarray(0,16),'decrypt');
      field.value='';
      const plain=new Uint8Array(await crypto.subtle.decrypt(
        {name:'AES-GCM',iv:bytes.subarray(16,28),tagLength:128}, await key, bytes.subarray(28)));
      const file=new Blob([plain],{type:'application/json'});
      plain.fill(0);
      get('unlock').remove();
      status.textContent='Копия открыта. JSON содержит финансовые данные без шифрования. Сохраните его в защищённом месте.';
      const save=get('json');
      save.hidden=false;save.onclick=()=>backupFile(file,'Bahamberg-ledger.json');
    }catch(_){
      field.value='';button.disabled=false;field.focus();
      status.textContent='Неверный пароль или файл повреждён.';
    }
  };
}
async function backupArchive(ledger,passphrase){
  function base64(bytes){
    let text='';
    for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(text);
  }
  // Format v1: 16-byte salt, 12-byte IV, ciphertext with 16-byte GCM tag.
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await backupKey(passphrase,salt,'encrypt');
  const enc=new TextEncoder(), input=enc.encode(JSON.stringify(ledger));
  let cipher;
  try {cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:iv,tagLength:128},key,input))}
  finally {input.fill(0)}
  const bytes=new Uint8Array(28+cipher.length);
  bytes.set(salt);bytes.set(iv,16);bytes.set(cipher,28);
  const code=[backupKey.toString(),backupFile.toString(),'('+backupReader.toString()+')();'].join('\n').replace(/\r\n?/g,'\n');
  const hash=base64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(code))));
  const head=`<!doctype html><html lang="ru"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BAHAMBERG · Резервная копия</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:24px 16px;min-height:100vh;display:grid;place-items:center;background:#0b1321;color:#eff6ff;font:16px/1.45 system-ui,sans-serif}
main{width:min(100%,460px);padding:clamp(20px,5vw,32px);background:#121f32;border:1px solid #27364b;border-radius:22px}
small{font-weight:700;letter-spacing:.2em;color:#85e6cb}h1{font-size:25px;margin:12px 0}p{color:#b6c9e1}
input,button{font:inherit;color:inherit;width:100%;padding:12px;border:1px solid #41536b;border-radius:12px;background:#1c2c42;margin-top:8px}
button{background:#85e6cb;color:#092822;font-weight:650;cursor:pointer;margin-top:14px}
</style><main><small>BAHAMBERG</small><h1>Резервная копия учёта</h1>
<p>Файл открывается без интернета. Открытие копии не меняет данные в приложении.</p>
<form id="unlock"><label for="phrase">Пароль резервной копии</label>
<input type="password" id="phrase" autocomplete="off" required><button id="open">Открыть копию</button></form>
<p id="status" role="status"></p><button id="json" hidden>Скачать JSON</button>
<noscript>Откройте этот файл на компьютере в браузере с включённым JavaScript.</noscript></main><div id="archive" hidden>`;
  return new Blob([head,base64(bytes),'</div><script>',code,'<\/script></html>'],{type:'text/html;charset=utf-8'});
}
function canBackup(){
  return !!(isManager()&&S.token&&S.ready&&unlocked());
}
function backupSheet(){
  if(!canBackup())return;
  if(!window.crypto||!crypto.subtle){toast('Для копии откройте приложение по HTTPS в современном браузере.');return}
  openSheet(shHead('Резервная копия','')+
    '<p class="hint" id="bkInfo">В копии будут последние сохранённые данные учёта без учётных записей. Придумайте отдельную фразу от 15 символов. Сохраните её отдельно от файла. Восстановить забытый пароль невозможно.</p>'+
    '<form id="bkForm"><div class="field"><label for="bkPass">Пароль копии</label><input id="bkPass" type="password" required autocomplete="new-password" aria-describedby="bkInfo" data-autofocus></div>'+
    '<div class="field"><label for="bkAgain">Повторите пароль</label><input id="bkAgain" type="password" required autocomplete="new-password"></div>'+
    '<div class="btn-row"><button class="btn" type="button" data-act="'+(isSuper()?'users':'close')+'">Назад</button><button class="btn pri" type="submit" id="bkPrepare">Подготовить копию</button></div></form>'+
    '<p class="hint" id="bkStatus" role="status"></p><div class="btn-row"><button id="bkDownload" hidden class="btn pri" type="button">Скачать копию</button></div>');
  $('bkForm').onsubmit=saveBackup;
}
async function saveBackup(e){
  e.preventDefault();
  const form=e.currentTarget, first=$('bkPass'), second=$('bkAgain'), button=$('bkPrepare'), status=$('bkStatus');
  if(button.disabled)return;
  const expired='Откройте раздел заново и подтвердите вход.';
  const pending=()=>SY.busy||JSON.stringify(snapshot())!==SY.last;
  if(!canBackup()){status.textContent=expired;return}
  if(Array.from(first.value.trim()).length<15){status.textContent='Введите не менее 15 символов.';first.focus();return}
  if(first.value!==first.value.trim()){status.textContent='Уберите пробелы в начале и конце.';first.focus();return}
  if(first.value!==second.value){status.textContent='Пароли не совпадают.';second.focus();return}
  if(pending()){status.textContent='Дождитесь сохранения изменений и повторите.';return}
  button.disabled=first.disabled=second.disabled=true;
  status.textContent='Получаем сохранённые данные…';
  try{
    const response=await rpc('bh_load',{p_token:S.token});
    if(!form.isConnected)return;
    if(!canBackup()||!response||!response.ok||response.role!=='manager'||response.mode!=='private'){status.textContent=expired;return}
    if(!validLedger(response)||pending()){status.textContent='Копия не создана. Проверьте состояние учёта и повторите.';return}
    status.textContent='Шифруем копию на устройстве…';
    const creating=backupArchive(response.data,first.value);
    first.value=second.value='';
    const file=await creating;
    if(!form.isConnected)return;
    if(!canBackup()){status.textContent=expired;return}
    const name='Bahamberg-'+new Date().toISOString().slice(0,19).replace(/:/g,'-')+'Z.html';
    form.remove();$('bkInfo').remove();
    status.textContent='Копия готова. Скачайте HTML и храните его отдельно от пароля. Откройте файл в браузере на компьютере, чтобы получить данные в формате JSON.';
    const save=$('bkDownload');
    save.hidden=false;
    save.onclick=()=>{if(canBackup())backupFile(file,name);else status.textContent=expired};
    save.focus();
  }catch(_){
    status.textContent='Копия не создана. Проверьте соединение и повторите.';
  }finally{
    first.value=second.value='';button.disabled=first.disabled=second.disabled=false;
  }
}

/* Раздача доступа отделена от разрешения вести учёт. */
function isSuper(){return isPrivate()&&S.ready&&S.isSuper===true}
function roleLabel(role){
  return role==='manager_owner'?'Собственник и управленец':roleNames[role]||roleNames.founder;
}
function adminButton(){
  if(isSuper())return '<button class="bell role-control" data-act="users" aria-label="Пользователи и роли" title="Пользователи и роли"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5.2 6-5.2s5.4 1.8 6 5.2M16 5.2a3 3 0 010 5.6M18 14.8c1.7.7 2.7 2.4 3 5.2"/></svg></button>';
  if(canBackup())return '<button class="bell" data-act="backup" aria-label="Резервная копия" title="Резервная копия"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg></button>';
  return '';
}
function accountRow(u){
  var chip=u.is_super?'<small class="account-chip">Суперучётка</small>':'';
  if(u.pending)chip+='<small class="account-chip waiting">Ожидает входа</small>';
  var name=u.name?esc(u.name):esc(fmtP(u.phone));
  return '<button type="button" class="fl-row user-row" data-act="u-edit" data-id="'+esc(u.phone)+'">'+
    '<span class="who"><b>'+name+(u.phone===S.phone?' · вы':'')+'</b>'+
    (u.name?'<span>'+esc(fmtP(u.phone))+'</span>':'')+
    '<span class="account-role">'+roleLabel(u.role)+'</span></span>'+chip+CHEV+'</button>';
}
function usersSheet(){
  if(!isSuper())return;
  var generation=accountGeneration,title=shHead('Пользователи и роли','');
  openSheet(title+'<p id="loadingUsers" class="hint">Загрузка…</p>');
  var marker=$('loadingUsers');
  function current(){return marker.isConnected&&generation===accountGeneration&&isSuper()}
  rpc('bh_users_list',{p_token:S.token}).then(function(r){
    if(!current())return;
    if(!r||!r.ok){returnOverview('Проверьте доступ к управлению пользователями');return}
    S.users=r.users;
    var users=r.users.slice().sort(function(a,b){return Number(b.is_super)-Number(a.is_super)||a.phone.localeCompare(b.phone)});
    var h=title+'<p class="hint">У каждого есть права учредителя. Откройте карточку, чтобы добавить или снять другие права.</p>'+
      '<div class="btn-row"><button class="btn pri" data-act="u-new">Добавить пользователя</button></div>'+
      '<div class="fl-list user-list">'+users.map(accountRow).join('')+'</div>';
    if(canBackup())h+='<div class="btn-row"><button class="btn" type="button" data-act="backup">Резервная копия</button></div>';
    openSheet(h);
  }).catch(function(){if(current())openSheet(title+'<p class="err">Нет связи с сервером</p><button class="btn" data-act="users">Повторить</button>')});
}
function roleOption(id,name,details,on,base){
  return '<label class="grant-option" for="'+id+'"><input type="checkbox" id="'+id+'"'+(on?' checked':'')+(base?' disabled':'')+'><span><b>'+name+(base?' · всегда':'')+'</b><small>'+details+'</small></span></label>';
}
function userForm(ph){
  if(!isSuper())return;
  var u=ph?(S.users||[]).find(function(x){return x.phone===ph}):null;
  if(ph&&!u)return;
  var me=!!(u&&u.is_super),role=u?u.role:'founder';
  S.form={uold:ph||'',own:me,role:role};
  var h=shHead(u?(me?'Мои права':'Права пользователя'):'Новый пользователь','');
  if(me)h+='<p class="grant-info">Только вы управляете пользователями. Эти права сохранятся при любом выборе ролей.</p>';
  h+='<div class="field"><label for="uName">Имя</label><input id="uName" placeholder="По желанию" autocomplete="off" maxlength="80" value="'+esc(u&&u.name||'')+'"></div>'+
    '<div class="field"><label for="uPhone">Телефон</label><input id="uPhone" type="tel" inputmode="tel" autocomplete="off" maxlength="20" value="'+(u?esc(fmtP(u.phone)):'+7 ')+'"'+(me?' readonly':'')+'></div>'+
    '<fieldset class="grant-options"><legend>Доступ в приватном режиме</legend>'+
    roleOption('uFounder','Учредитель','Арендаторы и статусы оплаты без сумм.',true,true)+
    roleOption('uOwner','Собственник','Просмотр финансов и постановка задач управленцу.',role==='owner'||role==='manager_owner')+
    roleOption('uManager','Управленец','Полный учёт, изменение и удаление записей, резервные копии.',role==='manager'||role==='manager_owner')+
    '</fieldset><p class="hint" id="uSummary" aria-live="polite"></p>'+
    '<p class="err" id="uErr" role="alert" hidden></p><div class="btn-row"><button class="btn" data-act="users">Назад</button><button class="btn pri" data-act="u-save">'+(u?'Сохранить':'Создать')+'</button></div>';
  if(u&&!me)h+='<div class="user-tools"><button class="access-link" data-act="u-invite" data-id="'+esc(ph)+'">'+(u.pending?'Выпустить новый код':'Восстановить доступ')+'</button>'+
    '<button class="access-link red-link" data-act="u-del" data-id="'+esc(ph)+'">Удалить пользователя</button></div>';
  openSheet(h);roleSummary();
}
function selectedRole(){
  var owner=$('uOwner').checked,manager=$('uManager').checked;
  return manager?(owner?'manager_owner':'manager'):(owner?'owner':'founder');
}
function roleSummary(){
  if(!$('uSummary')||!S.form||!isSuper())return;
  var switched=S.form.uold&&phoneDigits($('uPhone').value)!==S.form.uold;
  var text='Итоговые права — '+roleLabel(selectedRole()).toLowerCase()+'. ';
  if(!S.form.uold)text+='После создания получите одноразовый код.';
  else if(switched)text+='При смене номера старый доступ закроется. Для нового номера получите код.';
  else if(S.form.role!==selectedRole())text+=S.form.own?'После сохранения откроется «Обзор».':'Текущий приватный доступ пользователя завершится.';
  $('uSummary').textContent=text;
}
function accountAction(fn,args,onSuccess){
  if(!isSuper()||!$('uErr')||$('sheet').querySelector('[data-busy]'))return;
  var err=$('uErr'),generation=accountGeneration;
  var controls=Array.from($('sheet').querySelectorAll('button:enabled,input:enabled'));
  function current(){return generation===accountGeneration&&isSuper()&&err.isConnected}
  function finish(msg){
    controls.forEach(function(b){b.disabled=false});err.removeAttribute('data-busy');
    if(msg){err.textContent=msg;err.hidden=false}
  }
  err.hidden=true;err.dataset.busy='true';controls.forEach(function(b){b.disabled=true});
  rpc(fn,Object.assign({p_token:S.token},args)).then(function(r){
    if(!current())return;
    if(!r||!r.ok){
      var errors={exists:'Этот номер уже используется.',phone:'Проверьте номер телефона.',name:'Сократите имя до 80 символов.',self:'Номер суперучётки защищён.',notfound:'Пользователь не найден. Обновите список.',role:'Проверьте выбранные роли.'};
      if(r&&(r.err==='forbidden'||r.err==='auth')){returnOverview('Доступ завершён');return}
      finish(errors[r&&r.err]||'Изменения не подтверждены. Обновите список.');return;
    }
    finish();onSuccess(r);
  }).catch(function(){if(current())finish('Нет подтверждения. Проверьте связь и обновите список.')});
}
function showInvitation(r){
  if(!isSuper()||!r.code)return;
  var h=shHead('Одноразовый код',esc(fmtP(r.phone)))+
    '<p class="hint">Передайте код лично владельцу номера. Он действует 72 часа и показывается только сейчас.</p>'+
    '<div class="field"><label for="inviteCode">Код доступа</label><input class="invite-code" id="inviteCode" readonly autocomplete="off" spellcheck="false" value="'+esc(r.code)+'"></div>'+
    '<div class="btn-row"><button class="btn pri" data-act="u-copy">Скопировать код</button></div>'+
    '<p class="grant-info">На экране входа выберите «Активировать по коду», введите телефон и код, затем задайте свой пароль.</p>'+
    '<div class="btn-row"><button class="btn" data-act="users">К списку пользователей</button></div>';
  openSheet(h);
}
function copyInvitation(){
  var field=$('inviteCode');if(!isSuper()||!field)return;
  function manual(){if(field.isConnected){field.focus();field.select();toast('Код выделен. Скопируйте его вручную.')}}
  if(!navigator.clipboard){manual();return}
  navigator.clipboard.writeText(field.value).then(function(){if(field.isConnected)toast('Код скопирован')}).catch(manual);
}
function saveUser(confirmed){
  if(!isSuper()||!$('uPhone')||!S.form)return;
  var d=phoneDigits($('uPhone').value),old=S.form.uold,role=selectedRole(),me=S.form.own,changed=S.form.role!==role;
  function fail(msg){$('uErr').textContent=msg;$('uErr').hidden=false}
  if(d.length!==10){fail('Введите номер полностью');$('uPhone').focus();return}
  if(me&&changed&&(dirty()||SY.busy)){fail('Дождитесь сохранения последних изменений учёта.');return}
  if(old&&old!==d&&confirmed!==d){
    var e=$('uErr');e.hidden=false;e.innerHTML='Старый номер потеряет доступ. Подтвердите замену на '+esc(fmtP(d))+
      '.<div class="btn-row"><button class="btn danger" data-act="u-confirm-phone" data-id="'+esc(d)+'">Сменить номер</button></div>';return;
  }
  accountAction('bh_account_save',{p_old:old,p_phone:d,p_name:$('uName').value.trim(),p_role:role},function(r){
    if(me&&changed){returnOverview('Права сохранены. Откройте приватный режим заново.');return}
    if(r.code){showInvitation(r);return}
    usersSheet();toast('Права сохранены');
  });
}
function confirmAccount(ph,remove){
  if(!isSuper())return;
  var u=(S.users||[]).find(function(x){return x.phone===ph});
  if(!u||u.is_super)return;
  var h=shHead(remove?'Удалить пользователя?':'Создать новый код?',esc(fmtP(ph)))+
    '<p class="hint">'+(remove?'Все сеансы пользователя закроются. Записи учёта и история сохранятся.':
    'Прежний код перестанет действовать. '+(u.pending?'Передайте новый код лично владельцу номера.':'Текущий пароль останется действующим до активации нового кода. После неё все сеансы пользователя завершатся.'))+'</p>'+
    '<p class="err" role="alert" id="uErr" hidden></p><div class="btn-row"><button class="btn" data-act="u-edit" data-id="'+esc(ph)+'">Отмена</button>'+
    '<button class="btn '+(remove?'danger':'pri')+'" data-act="'+(remove?'u-del-yes':'u-invite-yes')+'" data-id="'+esc(ph)+'">'+(remove?'Удалить':'Создать код')+'</button></div>';
  openSheet(h);
}

/* ================= каркас ================= */
function applyTheme(){try{document.querySelector('meta[name="theme-color"]').content=S.night?'#121f32':'#ffffff';document.documentElement.setAttribute('data-theme',S.night?'dark':'light');localStorage.setItem('bh_night',S.night?'1':'0')}catch(e){}}
function render(){
  if(expireIfNeeded())return;
  if(!canVisit(S.view))S.view='zdanie';
  document.querySelector('.nav-in').classList.toggle('limited',isLimited());
  document.querySelectorAll('.nav-b').forEach(function(b){b.hidden=!canVisit(b.dataset.id)});
  var showingBuilding=!!(S.token&&S.ready&&S.view==='zdanie'&&S.floor===null);
  document.body.classList.toggle('ar-home',showingBuilding);
  if(!showingBuilding&&AR.host)arClear();
  var who=$('who');
  if(!S.token){document.body.classList.add('auth'); who.innerHTML='<b>'+mName(CUR)+'</b>учёт аренды'; lockBar(); renderLogin(); return}
  var nn=S.ready&&notifOn()?notices().n:0;
  who.innerHTML='<span class="who-top">'+arTheme()+accountKey()+adminButton()+'<button class="bell" data-act="notif" aria-label="Напоминания'+(nn?': '+nn:'')+'"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0112 0c0 5 2 6.5 2 6.5H4S6 14 6 9z"/><path d="M10 19.5a2.2 2.2 0 004 0"/></svg>'+(nn?'<i>'+nn+'</i>':'')+'</button><b>'+mName(CUR)+'</b></span><span class="sync" id="sync"></span><button class="out" data-act="logout">Выйти</button>';
  lockBar();
  if(!S.ready){
    document.body.classList.add('auth');
    $('view').innerHTML='<section class="card login">'+(S.loadErr?'<p class="err" style="margin:0 0 4px">'+(S.emptyLedger?'Не удалось получить полные данные учёта. Сохранение отключено.':'Нет связи с сервером')+'</p><div class="btn-row"><button class="btn pri" data-act="retry">Повторить</button></div>':'<p class="hint" style="margin:0;text-align:center">Загрузка…</p>')+'</section>';
    return;
  }
  document.body.classList.remove('auth');
  if(isLimited()) renderLimited(); else if(S.view==='arendatory') renderTenants(); else if(S.view==='raskhody') renderExpenses(); else if(S.view==='otchet') renderReport(); else if(S.floor!==null) renderFloor(); else renderFacade();
  S.anim=false;
  var bs=document.querySelectorAll('.nav-b'); for(var i=0;i<bs.length;i++) bs[i].setAttribute('aria-current',bs[i].getAttribute('data-id')===S.view?'page':'false');
  queueSave();
}
function go(v){ if(!canVisit(v))return; S.view=v; if(v==='zdanie'){S.floor=null;S.sel=null;S.edit=false} render(); window.scrollTo(0,0); try{ if(location.hash!=='#'+v) location.hash=v; }catch(e){} }
var lastFocus=null;
function openSheet(html){
  if($('sheetWrap').hidden) lastFocus=document.activeElement;
  $('toast').hidden=true; $('sheet').innerHTML=html; $('sheetWrap').hidden=false; $('sheet').scrollTop=0; document.documentElement.style.overflow='hidden';
  var f=$('sheet').querySelector('[data-autofocus]')||$('sheet').querySelector('.x'); if(f) f.focus();
}
function closeSheet(){
  $('sheetWrap').hidden=true; $('sheet').innerHTML=''; document.documentElement.style.overflow=''; S.calc=null; S.form=null; S.sheetT=null;
  if(lastFocus&&document.contains(lastFocus)) lastFocus.focus();
}
function shHead(title,sub){return '<div class="sh-h"><div><h3 id="shTitle">'+title+'</h3>'+(sub?'<p>'+sub+'</p>':'')+'</div><button class="x" data-act="close" aria-label="Закрыть">×</button></div>'}
var toastT=null;
function toast(msg){var t=$('toast'); t.textContent=msg; t.hidden=false; clearTimeout(toastT); toastT=setTimeout(function(){t.hidden=true},2800)}

/* В режиме чтения доступны только просмотр, фильтры и собственный пароль. */
var COMMON=['nav','close','retry','logout','pw-x','private-open','lock','floor','facade','night','zone','notif','my-password'];
var READ=['open-t','show-floor','tf','tm','debtors','hist','recon','rc-w','rent-now','expenses-now','new-note','note-add','em','etab','ecat','exp-view','rp','report-month'];
function canAct(a){
  if(a==='activate'||a==='back-login')return !S.token;
  if(a==='users'||a.indexOf('u-')===0)return isSuper();
  if(a==='backup')return canBackup();
  if(COMMON.includes(a))return true;
  if(!S.ready)return false;
  if(isManager())return true;
  if(isOwner())return READ.includes(a);
  return a==='tenant-space'||(hasStatuses()&&(a==='tf'||a==='debtors'));
}
document.addEventListener('click',function(ev){
  if(expireIfNeeded())return;
  if(ev.target===$('pwWrap')){closePassword();return}
  if(ev.target===$('sheetWrap')){closeSheet();return}
  if(Date.now()-B.skip<400&&ev.target.closest&&ev.target.closest('#scene')) return;
  var b=ev.target.closest('[data-act]'); if(!b) return;
  var a=b.getAttribute('data-act'), id=b.getAttribute('data-id'), t, c, amt, q;
  if(!canAct(a))return;
  switch(a){
    case 'nav': go(id); break;
    case 'close': closeSheet(); break;
    case 'activate': activationPage();break;
    case 'back-login': loginPage(phoneDigits($('acPhone').value));break;
    case 'retry': render(); loadState(); break;
    case 'logout': logout(); break;
    case 'pw-x': closePassword();break;
    case 'private-open': askPass();break;
    case 'tenant-space': if(isLimited())limitedSpace(id);break;
    case 'exp-view': if(isOwner())viewExpense(id);break;
    case 'lock':
      if(SY.busy||dirty()){if(!SY.busy)doSave();toast('Дождитесь подтверждения сохранения');break}
      returnOverview();break;
    case 'floor': if(S.floor===id) break; enterFloor(id); break;
    case 'facade': S.floor=null; S.sel=null; S.edit=false; S.anim=true; render(); break;
    case 'night': S.night=!S.night; applyTheme(); render(); break;
    case 'zone':
      if(S.edit){if(S.sel!==id){S.vsel=null;S.esel=null} S.sel=id; render(); break;}
      S.sel=S.sel===id?null:id; render();
      if(S.sel&&window.innerWidth<900){var zs=$('zoneSide'); if(zs&&zs.scrollIntoView) zs.scrollIntoView({behavior:reduce?'auto':'smooth',block:'nearest'});}
      break;
    case 'edit-on': S.edit=true; render(); break;
    case 'edit-off': S.edit=false; render(); break;
    case 'z-add': (function(){var n=zonesOf(S.floor).length, z={id:'z'+(++S.seq),f:S.floor,t:null,a:null,pts:rectPts(HX+20+(n%5)*10,HY+15+(n%5)*10,70,60)}; ZL.push(z); S.edit=true; S.sel=z.id; S.vsel=null; S.esel=null; render();})(); break;
    case 'z-del': $('zDel').innerHTML='<button class="btn danger" data-act="z-del-yes">Точно удалить?</button><button class="btn" data-act="z-del-no">Оставить</button>'; break;
    case 'z-del-no': render(); break;
    case 'z-del-yes': ZL=ZL.filter(function(z){return z.id!==S.sel}); S.sel=null; render(); toast('Блок удалён'); break;
    case 'z-vadd': (function(){
      var z=zById(S.sel); if(!z) return; var n=z.pts.length, e=S.esel, i, bl=-1;
      if(e==null||e>=n){ for(i=0;i<n;i++){var w=z.pts[(i+1)%n], l=Math.abs(w[0]-z.pts[i][0])+Math.abs(w[1]-z.pts[i][1]); if(l>bl){bl=l;e=i}} }
      var p=z.pts[e], r=z.pts[(e+1)%n]; z.pts.splice(e+1,0,[Math.round((p[0]+r[0])/5)*2.5,Math.round((p[1]+r[1])/5)*2.5]); S.vsel=e+1; S.esel=null; render();
    })(); break;
    case 'z-vdel': (function(){var z=zById(S.sel); if(!z||S.vsel==null||z.pts.length<=3) return; z.pts.splice(S.vsel,1); S.vsel=null; if(!z.t) z.a=null; render();})(); break;
    case 'open-t': tenantSheet(id); break;
    case 'show-floor':
      var tz=ZL.filter(function(z){return z.t===id})[0];
      if(!tz){toast('Арендатор пока не размещён на плане');break}
      closeSheet(); S.view='zdanie'; S.edit=false; S.anim=true; S.floor=tz.f; S.sel=tz.id; render(); window.scrollTo(0,0); try{location.hash='zdanie'}catch(e){} break;
    case 'tf': S.tf=id; render(); break;
    case 'tm': S.tm=Math.max(minT(),Math.min(CUR,S.tm+parseInt(id,10))); render(); break;
    case 'debtors': S.tf='debt'; S.tm=CUR; go('arendatory'); break;
    case 'pay': t=tById(id); c=rec(t,S.tm); if(c){c.paid=c.due; render(); toast(t.n+': получено '+rub(c.due));} break;
    case 'pay-full': t=tById(id); c=rec(t,S.tm); if(c){c.paid=c.due; render(); tenantSheet(id); toast('Оплата за '+mLow(S.tm)+' записана');} break;
    case 'pay-save': t=tById(id); c=rec(t,S.tm); if(c){c.paid=Math.max(0,Math.round(num($('payAmt').value))); render(); tenantSheet(id); toast(t.n+': записано '+rub(c.paid));} break;
    case 'debt-pay':
      t=tById(id); amt=Math.round(num($('debtPay').value)); var er=$('debtErr');
      if(amt<=0){er.textContent='Впишите сумму, которую получили';er.hidden=false;$('debtPay').focus();break}
      var used=payOld(t,amt); render(); tenantSheet(id); toast('В счёт долга записано '+rub(used)); break;
    case 'debt-wipe': $('wipeRow').innerHTML='<button class="btn danger sm" data-act="debt-wipe-yes" data-id="'+id+'">Точно списать весь долг?</button><button class="btn sm" data-act="debt-wipe-no" data-id="'+id+'">Отмена</button>'; break;
    case 'debt-wipe-no': tenantSheet(id); break;
    case 'debt-wipe-yes':
      t=tById(id); t.prev=0;
      Object.keys(t.led).forEach(function(k){var x=t.led[k]; if(x.due>x.paid) x.due=x.paid;});
      S.utils.forEach(function(u){u.rows=u.rows.filter(function(x){return !(x.t===t.id&&!x.paid)})});
      render(); tenantSheet(id); toast(t.n+': долг списан'); break;
    case 'hist': histSheet(id); break;
    case 'h-ok': q=id.split('|'); t=tById(q[0]); c=rec(t,+q[1]); if(c){c.paid=c.paid>=c.due?0:c.due; render(); histUpd(t,+q[1]);} break;
    case 'h-all': t=tById(id); Object.keys(t.led).forEach(function(k){var x=t.led[k]; if(x.paid<x.due) x.paid=x.due}); render(); histSheet(id); toast('Все месяцы отмечены оплаченными'); break;
    case 'h-clear': $('hClr').innerHTML='<button class="btn sm danger" data-act="h-clear-yes" data-id="'+id+'">Точно очистить?</button><button class="btn sm" data-act="hist" data-id="'+id+'">Отмена</button>'; break;
    case 'h-clear-yes': t=tById(id); t.prev=0; Object.keys(t.led).forEach(function(k){t.led[k]={due:0,paid:0}}); render(); histSheet(id); toast('История очищена — впишите суммы заново'); break;
    case 'recon': S.rw=CUR; reconSheet(); break;
    case 'rc-w': S.rw=Math.max(Math.min(CUR,minT()+5),Math.min(CUR,S.rw+parseInt(id,10)*6)); reconSheet(); break;
    case 'rc': q=id.split('|'); c=rec(tById(q[0]),+q[1]); if(c){c.paid=c.paid>=c.due?0:c.due; render(); reconSheet();} break;
    case 'rc-all': T.forEach(function(x){var r=rec(x,+id); if(r&&r.due) r.paid=Math.max(r.paid,r.due)}); render(); reconSheet(); break;
    case 't-new': tenantForm(null); break;
    case 't-edit': tenantForm(id); break;
    case 't-save': saveTenant(); break;
    case 't-out': $('tfOut').innerHTML='<button class="btn danger" data-act="t-out-yes">Точно выехал?</button><button class="btn" data-act="t-out-no">Отмена</button>'; break;
    case 't-out-no': $('tfOut').innerHTML='<button class="btn danger" data-act="t-out">Арендатор выехал</button>'; break;
    case 't-out-yes': t=tById(S.form.tid); t.end=CUR; ZL.forEach(function(z){if(z.t===t.id){z.t=null;z.a=null}}); closeSheet(); render(); toast(t.n+': выехал, помещение свободно'); break;
    case 'notif': notifSheet(); break;
    case 'rent-now': S.tf='all'; S.tm=CUR; go('arendatory'); break;
    case 'expenses-now': S.em=CUR;S.etab='exp';S.ecat='all';go('raskhody');break;
    case 'new-note': notifSheet();$('ntText').focus();$('ntText').scrollIntoView({block:'nearest'});break;
    case 'users': usersSheet(); break;
    case 'backup': backupSheet(); break;
    case 'my-password': myPasswordSheet(); break;
    case 'u-new': userForm(null); break;
    case 'u-edit': userForm(id); break;
    case 'u-save': saveUser(); break;
    case 'u-confirm-phone': saveUser(id);break;
    case 'u-del': confirmAccount(id,true);break;
    case 'u-invite': confirmAccount(id,false);break;
    case 'u-invite-yes': accountAction('bh_account_invite',{p_phone:id},showInvitation);break;
    case 'u-copy': copyInvitation();break;
    case 'u-del-yes': accountAction('bh_user_del',{p_phone:id},function(){usersSheet();toast('Пользователь удалён')});break;
    case 'note-add': createTask(b);break;
    case 'note-del': S.notes=S.notes.filter(function(n){return n.id!==id}); render(); notifSheet(); break;
    case 'em': S.em=Math.max(MINM,Math.min(CUR,S.em+parseInt(id,10))); S.ecat='all'; render(); break;
    case 'etab': S.etab=id; render(); break;
    case 'ecat': S.ecat=id; render(); break;
    case 'exp-new': expSheet(null); break;
    case 'exp-edit': expSheet(id); break;
    case 'form-cat': S.form.cat=id; drawExpCats(); break;
    case 'exp-save': saveExp(); break;
    case 'exp-del': $('expDel').innerHTML='<button class="btn danger" data-act="exp-del-yes">Точно удалить?</button><button class="btn" data-act="exp-del-no">Оставить</button>'; break;
    case 'exp-del-no': $('expDel').innerHTML='<button class="btn danger" data-act="exp-del">Удалить запись</button>'; break;
    case 'exp-del-yes': var fid=S.form.id; S.expenses=S.expenses.filter(function(x){return x.id!==fid}); closeSheet(); render(); toast('Запись удалена'); break;
    case 'upay': var p2=id.split('|'); S.utils.forEach(function(u){if(u.id===p2[0])u.rows.forEach(function(x){if(x.t===p2[1])x.paid=!x.paid})}); render(); break;
    case 'calc': calcSheet(); break;
    case 'calc-svc': calcRead(); S.calc.svc=id; calcSheet(); break;
    case 'calc-issue': calcIssue(); break;
    case 'rp': S.rp=parseInt(id,10); render(); break;
    case 'report-month': if(S.rp)S.reportEnd=Math.max(minAll(),Math.min(CUR,S.reportEnd+parseInt(id,10))); render(); break;
  }
});
function capShow(ev){var el=ev.target.closest&&ev.target.closest('[data-cap]'); if(!el) return; var o=$(el.getAttribute('data-cap-for')); if(o) o.textContent=el.getAttribute('data-cap');}
document.addEventListener('mouseover',capShow); document.addEventListener('focusin',capShow); document.addEventListener('click',capShow);
document.addEventListener('input',function(ev){
  if(['lgPhone','acPhone','uPhone'].includes(ev.target.id)){
    ev.target.value=fmtPhone(ev.target.value);
    if(ev.target.id==='uPhone')roleSummary();
    return;
  }
  if(S.calc&&$('sheet').contains(ev.target)){calcRead();drawCalc();}
});
document.addEventListener('change',function(ev){
  var el=ev.target, run;
  if(el.id==='ntOn'){try{localStorage.setItem('bh_notif',el.checked?'1':'0')}catch(e){} render(); return}
  if(el.id==='uOwner'||el.id==='uManager'){roleSummary();return}
  if(!isManager())return;
  if(el.getAttribute&&el.getAttribute('data-note')){var nid=el.getAttribute('data-note'); S.notes.forEach(function(n){if(n.id===nid)n.done=el.checked}); render(); notifSheet(); return}
  if(el.getAttribute&&el.getAttribute('data-h')){
    var tid=el.getAttribute('data-t'), mi=+el.getAttribute('data-i'), fld=el.getAttribute('data-h'), val=Math.max(0,Math.round(num(el.value)));
    run=function(){var t=tById(tid), c=t.led[mi]||(t.led[mi]={due:0,paid:0}); c[fld]=val; render(); histUpd(t,mi);};
    if(isManager())run();return;
  }
  if(el.id==='zTenant'||el.id==='zA'){
    var zid=S.sel, isT=el.id==='zTenant', v=el.value;
    run=function(){
      var z=zById(zid); if(!z) return;
      if(isT){ z.t=v||null; z.a=null; render(); toast(z.t?'Блок закреплён: '+tById(z.t).n:'Блок отмечен свободным'); }
      else { var k=Math.round(num(v)); if(k>0){ if(z.t&&ZL.filter(function(x){return x.t===z.t}).length===1) tById(z.t).a=k; else z.a=k; } render(); }
    };
    if(isManager())run();return;
  }
  if(S.calc&&$('sheet').contains(el)){calcRead();drawCalc();}
});
document.addEventListener('keydown',function(ev){
  if(ev.key==='Escape'&&!$('pwWrap').hidden){closePassword();return}
  if(ev.key==='Escape'&&!$('sheetWrap').hidden){closeSheet();return}
  if((ev.key==='Enter'||ev.key===' ')&&ev.target.getAttribute&&ev.target.getAttribute('role')==='button'&&ev.target.tagName!=='BUTTON'){ev.preventDefault();ev.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}
});
/* Ограничение действует и при сне устройства, возврате из кэша и отключении сети. */
function refreshAccess(){
  if(expireIfNeeded()||document.visibilityState!=='visible'||!S.ready)return;
  var n=new Date();
  if(Math.max(0,(n.getFullYear()-2025)*12+n.getMonth()-7)!==CUR&&!dirty()){location.reload();return}
  if(!privateToken&&(!$('sheetWrap').hidden||!$('pwWrap').hidden))return;
  loadState(true);
}
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState==='visible'){
    refreshAccess();document.body.style.visibility='';
  }else{
    if(privateToken)document.body.style.visibility='hidden';
    if(dirty()&&!SY.busy)doSave();
  }
});
window.addEventListener('focus',expireIfNeeded);
window.addEventListener('pagehide',function(){closePassword();if(privateToken)returnOverview('',true)});
window.addEventListener('pageshow',function(e){if(e.persisted){render();refreshAccess();document.body.style.visibility=''}});
window.addEventListener('storage',function(e){
  if(e.key==='bh_tok'&&S.token&&e.newValue!==S.token)location.reload();
});
setInterval(refreshAccess,30000);
function fromHash(){
  if(expireIfNeeded())return;
  var h=location.hash.slice(1);
  if(!canVisit(h))return;
  if(S.view!==h){S.view=h;if(h==='zdanie'){S.floor=null;S.sel=null;S.edit=false}render()}
}
window.addEventListener('hashchange',fromHash);
if(canVisit(location.hash.slice(1)))S.view=location.hash.slice(1);
try{S.token=localStorage.getItem('bh_tok')||null;S.user=localStorage.getItem('bh_user')||null;S.phone=localStorage.getItem('bh_ph')||null;var nv=localStorage.getItem('bh_night');S.night=nv!=null?nv==='1':!!(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)}catch(e){}
applyTheme();
render();
if(S.token)loadState();
else if(location.hash==='#activate')activationPage();
})();
