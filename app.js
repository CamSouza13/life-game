
(function(){
"use strict";
var AREAS={
  scholar:{label:"Lore",desc:"The Archive: PhD, teaching, reading",flavor:"A tower of ledgers and star charts. What is learned here is kept.",titles:["Novice Scribe","Archivist","Loremaster","Sage","Grand Archivist"]},
  founder:{label:"Guildcraft",desc:"The Orbital Guild: Orbital Ecology",flavor:"A workshop that builds gardens for places with no soil.",titles:["Guild Initiate","Artificer","Guildmaster","Orbital Warden","High Architect"]},
  explorer:{label:"Wayfaring",desc:"The Northern Reach: 32 North",flavor:"Cold water, long passages, and crews that come home changed.",titles:["Deckhand","Pathfinder","Navigator","Captain of the Reach","Admiral"]},
  provider:{label:"Fortune",desc:"The Treasury: jobs and income",flavor:"Every other realm is paid for here.",titles:["Coin Counter","Merchant","Quartermaster","Treasurer","Lord of the Vault"]},
  maker:{label:"Bardcraft",desc:"The Bard's Hall: film and books",flavor:"Stories told well enough that they travel without you.",titles:["Apprentice Bard","Storyteller","Chronicler","Master Bard","Voice of the Realm"]},
  athlete:{label:"Vigor",desc:"The Proving Ground: body and training",flavor:"Water, rock and snow. The body that carries the rest.",titles:["Greenhorn","Waterman","Mountaineer","Ironclad","Champion of the Reach"]}
};
var TITLE_AT=[1,2,4,6,9];
var EMB={
  scholar:'<path d="M8 18 Q16 14 24 18 Q32 14 40 18 V40 Q32 36 24 40 Q16 36 8 40 Z"/><path d="M24 18 V40"/><path d="M24 3 l1.6 3.9 3.9 1.6 -3.9 1.6 -1.6 3.9 -1.6 -3.9 -3.9 -1.6 3.9 -1.6 Z"/>',
  founder:'<circle cx="24" cy="24" r="8"/><ellipse cx="24" cy="24" rx="19" ry="7" transform="rotate(-25 24 24)"/><circle cx="40" cy="11" r="2"/>',
  explorer:'<circle cx="24" cy="24" r="18"/><path d="M24 10 L28 24 L24 38 L20 24 Z"/><path d="M24 6 V9 M24 39 V42 M6 24 H9 M39 24 H42"/>',
  provider:'<ellipse cx="24" cy="14" rx="13" ry="5"/><path d="M11 14 V22 Q11 27 24 27 Q37 27 37 22 V14"/><path d="M11 22 V30 Q11 35 24 35 Q37 35 37 30 V22"/><path d="M11 30 V36 Q11 41 24 41 Q37 41 37 36 V30"/>',
  maker:'<path d="M38 6 C22 8 13 20 11 37 C21 33 36 25 38 6 Z"/><path d="M11 37 L6 43 M14 33 L31 14"/>',
  athlete:'<path d="M4 38 L18 14 L26 26 L32 18 L44 38 Z"/><path d="M14 21 L18 25 L22 20"/><path d="M4 43 Q10 39 16 43 T28 43 T40 43"/>'
};
var AREA_KEYS=Object.keys(AREAS);
var RANKS=[[1,"Apprentice"],[3,"Journeyman"],[6,"Adept"],[10,"Warden"],[15,"Archmage"]];
var TABS=[["tree","Skill Tree"],["quest","Quests"],["milestone","Great Deeds"],["book","Tomes"],["daily","Daily Rites"],["income","Treasury"],["chron","Chronicle"]];
var XP_PER_LEVEL=60, DOLLARS_PER_XP=20;

var S={quests:[],habits:[],income:[],settings:{},ready:{quests:false,habits:false,income:false},
       db:null,offline:false,tab:"tree",realm:null,sel:null,lastLevel:null,pending:{},sure:null,slow:false};
try{var t=localStorage.getItem("sheet-tab"); if(t&&TABS.some(function(x){return x[0]===t})) S.tab=t;}catch(e){}

function $(id){return document.getElementById(id)}
function el(tag,attrs){
  var n=document.createElement(tag),i,k;
  if(attrs) for(k in attrs){
    if(k==="text") n.textContent=attrs[k];
    else if(k==="on") for(i in attrs.on) n.addEventListener(i,attrs.on[i]);
    else if(attrs[k]===true) n.setAttribute(k,"");
    else if(attrs[k]!==false&&attrs[k]!=null) n.setAttribute(k,attrs[k]);
  }
  for(i=2;i<arguments.length;i++){var c=arguments[i]; if(c==null||c===false) continue; n.appendChild(typeof c==="string"?document.createTextNode(c):c);}
  return n;
}
function today(){return new Date().toLocaleDateString("en-CA")}
function dayOffset(n){var d=new Date(); d.setDate(d.getDate()-n); return d.toLocaleDateString("en-CA")}
function fmtDate(iso){ if(!iso) return ""; var p=String(iso).split("-"); if(p.length<3) return String(iso);
  var d=new Date(+p[0],+p[1]-1,+p[2]); return d.toLocaleDateString(undefined,{month:"short",day:"numeric"}); }
function money(n){return "$"+Math.round(n).toLocaleString()}
function num(v){var n=Number(v); return isFinite(n)?n:0}
function areaOf(k){return AREAS[k]?k:"maker"}
function allReady(){return S.ready.quests&&S.ready.habits&&S.ready.income}

function habitDays(h){var d=h.days||{},c=0,k; for(k in d) if(d[k]===true) c++; return c}
function streak(h){var d=h.days||{},n=0,i=0; if(d[today()]!==true) i=1;
  while(d[dayOffset(i)]===true){n++;i++} return n}

function compute(){
  var by={},total=0; AREA_KEYS.forEach(function(k){by[k]=0});
  S.quests.forEach(function(q){ if(q.done===true) by[areaOf(q.area)]+=num(q.xp) });
  S.habits.forEach(function(h){ by[areaOf(h.area)]+=habitDays(h)*num(h.xp) });
  var earned=0; S.income.forEach(function(e){earned+=num(e.amount)});
  by.provider+=Math.floor(earned/DOLLARS_PER_XP);
  AREA_KEYS.forEach(function(k){total+=by[k]});
  var level=1+Math.floor(Math.sqrt(total/XP_PER_LEVEL));
  var floor=XP_PER_LEVEL*(level-1)*(level-1), next=XP_PER_LEVEL*level*level;
  var rank=RANKS[0][1]; RANKS.forEach(function(r){ if(level>=r[0]) rank=r[1] });
  return {by:by,total:total,level:level,floor:floor,next:next,rank:rank,earned:earned};
}

var toastTimer=null;
function toast(msg){var t=$("toast"); t.textContent=msg; t.hidden=false; clearTimeout(toastTimer); toastTimer=setTimeout(function(){t.hidden=true},2600)}
function notice(msg){var n=$("notice"); if(!msg){n.hidden=true;n.textContent="";return} n.textContent=msg; n.hidden=false}

function write(key,fn){
  if(!S.db){notice("Enter the password to make changes.");return Promise.resolve(false)}
  if(S.pending[key]) return Promise.resolve(false);
  S.pending[key]=true;
  return Promise.resolve().then(fn).then(function(){delete S.pending[key];return true},function(e){
    delete S.pending[key];
    var code=e&&e.code;
    if(code==="quota_exceeded") notice("The sheet is full. Remove some finished items, then try again.");
    else if(code==="invalid_argument"||code==="not_granted"||code==="revoked") notice("That change was not saved. Enter the password again, then retry.");
    else notice("That change was not saved. Check your connection and try again.");
    render(); return false;
  });
}

/* ---------- render ---------- */
function renderHead(c){
  $("lvl").textContent=String(c.level); $("rank").textContent=c.rank;
  var into=c.total-c.floor, span=c.next-c.floor, pct=span>0?Math.round(100*into/span):0;
  $("xptext").textContent=c.total.toLocaleString()+" XP. "+(c.next-c.total).toLocaleString()+" to level "+(c.level+1);
  $("xpbar").style.width=pct+"%"; $("xpbarwrap").setAttribute("aria-valuenow",String(pct));
  var ri=0; RANKS.forEach(function(r,i){ if(c.level>=r[0]) ri=i }); setLook(ri+1,c.level);
  var rk=$("ranks"); rk.textContent="";
  RANKS.forEach(function(r){ rk.appendChild(el("span",{class:c.level>=r[0]?"on":"",title:"Reached at level "+r[0],text:r[1]+" "+r[0]})) });
  var deeds=0; S.quests.forEach(function(q){ if(q.kind==="milestone"&&q.done===true) deeds++ });
  drawScene(c.level,deeds);
}
function renderStats(c){
  var box=$("stats"), max=1; AREA_KEYS.forEach(function(k){max=Math.max(max,c.by[k])});
  box.textContent="";
  AREA_KEYS.forEach(function(k){
    var bar=el("div",{class:"bar"},el("i")); bar.firstChild.style.width=Math.round(100*c.by[k]/max)+"%";
    box.appendChild(el("button",{type:"button",class:"stat",id:"stat-"+k,"aria-pressed":S.tab==="tree"&&S.realm===k?"true":"false","aria-label":"Open the "+AREAS[k].label+" realm, "+c.by[k]+" XP",on:{click:function(){openRealm(k)}}},
      emblem(k),el("span",{class:"label",text:AREAS[k].label}),el("span",{class:"v",text:c.by[k].toLocaleString()}),bar,el("span",{class:"d",text:AREAS[k].desc})));
  });
}
/* ---------- skill tree ---------- */
var NS="http://www.w3.org/2000/svg";
function sv(tag,attrs){var n=document.createElementNS(NS,tag),k; for(k in attrs) n.setAttribute(k,attrs[k]); return n}
function hash(s){var h=2166136261,i; for(i=0;i<s.length;i++){h^=s.charCodeAt(i); h=Math.imul(h,16777619)} return (h>>>0)/4294967295}
function skillLevel(xp){var l=1+Math.floor(Math.sqrt(xp/25)); return {l:l,floor:25*(l-1)*(l-1),next:25*l*l}}
function starPath(cx,cy,R,r){var p="",i,a,rad; for(i=0;i<8;i++){rad=i%2?r:R; a=Math.PI/4*i-Math.PI/2; p+=(i?"L":"M")+(cx+rad*Math.cos(a)).toFixed(1)+" "+(cy+rad*Math.sin(a)).toFixed(1)} return p+"Z"}
function pickStar(id){S.sel=id; S.sure=null; render()}
function shortOf(q){ var t=String(q.short||"").trim(); if(t) return t; var w=String(q.title||"Untitled").replace(/^(the|a|an|to)\s+/i,"").split(/\s+/)[0]||"Quest"; return w.length>12?w.slice(0,11)+"…":w }
function branchOf(q){ return String(q.branch||"").trim()||"Path" }
/* a realm's tree: branches are columns, each a chain that climbs from quests through tomes to great deeds */
function realmTree(k){
  var rank={quest:0,book:1,milestone:2}, items=S.quests.filter(function(q){return areaOf(q.area)===k}), map={}, names=[];
  items.sort(function(a,b){return (rank[a.kind]||0)-(rank[b.kind]||0) || num(a.order)-num(b.order) || String(a.title).localeCompare(String(b.title))});
  items.forEach(function(q){var n=branchOf(q); if(!map[n]){map[n]=[];names.push(n)} map[n].push(q)});
  names.sort(function(x,y){ return (x==="Reading")-(y==="Reading") || map[y].length-map[x].length || x.localeCompare(y) });
  var avail=[]; var branches=names.map(function(n){ var first=null; map[n].forEach(function(q){ if(!first&&q.done!==true) first=q }); if(first) avail.push(first); return {name:n,nodes:map[n],next:first} });
  return {items:items,branches:branches,avail:avail};
}
function constellation(k,big){
  var T=realmTree(k), nb=Math.max(1,T.branches.length), maxLen=1; T.branches.forEach(function(b){maxLen=Math.max(maxLen,b.nodes.length)});
  var W=big?760:300, gap=big?76:42, padT=big?44:30, padB=big?52:38, H=padT+padB+gap*maxLen, sway=Math.min(big?34:12,W/nb*0.2), sid=k+(big?"b":"s");
  var svg=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"sky"+(big?" big":""),role:"group","aria-label":AREAS[k].label+" skill tree"});
  var defs=sv("defs",{}); defs.innerHTML='<radialGradient id="on-'+sid+'" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff6d8"/><stop offset=".45" stop-color="#e3c376"/><stop offset="1" stop-color="#8a6a1e"/></radialGradient><radialGradient id="off-'+sid+'" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#3a4a6c"/><stop offset="1" stop-color="#0a1020"/></radialGradient><filter id="gl-'+sid+'" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="'+(big?4:2.6)+'"/></filter>';
  svg.appendChild(defs);
  var rx=W/2, ry=H-padB+(big?16:10), pts=[];
  T.branches.forEach(function(b,bi){
    var cx=W*(bi+0.5)/nb;
    b.nodes.forEach(function(q,j){ pts.push({q:q,b:b,j:j,x:cx+(j%2?1:-1)*sway*(0.3+0.7*hash(q.id+"x")),y:H-padB-(j+0.55)*gap}) });
    var top=sv("text",{x:cx.toFixed(1),y:(padT-(big?20:14)).toFixed(1),"class":"blab"}); top.textContent=b.name; svg.appendChild(top);
  });
  function curve(x1,y1,x2,y2,cls){ var my=(y1+y2)/2; svg.appendChild(sv("path",{d:"M"+x1.toFixed(1)+" "+y1.toFixed(1)+" C"+x1.toFixed(1)+" "+my.toFixed(1)+" "+x2.toFixed(1)+" "+my.toFixed(1)+" "+x2.toFixed(1)+" "+y2.toFixed(1),"class":cls})) }
  pts.forEach(function(a){
    var prev=a.j===0?null:pts.filter(function(o){return o.b===a.b&&o.j===a.j-1})[0];
    var px=prev?prev.x:rx, py=prev?prev.y:ry, lit=a.q.done===true&&(!prev||prev.q.done===true), nxt=a.b.next===a.q;
    curve(px,py,a.x,a.y,"edge"+(lit?" lit":nxt?" nxt":""));
  });
  if(HAS["emb-"+k]) svg.appendChild(sv("image",{href:"emb-"+k+".jpg",x:(rx-(big?22:15)).toFixed(1),y:(ry-(big?22:15)).toFixed(1),width:big?44:30,height:big?44:30,"class":"rootimg"}));
  else svg.appendChild(sv("circle",{cx:rx,cy:ry,r:big?9:6,"class":"root"}));
  pts.forEach(function(a){
    var q=a.q, done=q.done===true, x=a.x.toFixed(1), y=a.y.toFixed(1), nxt=a.b.next===q, far=!done&&!nxt, R=big?7.5:5.2;
    var g=sv("g",{id:"star-"+q.id,"class":"node "+q.kind+(done?" done":"")+(nxt?" avail":"")+(far?" far":"")+(S.sel===q.id?" sel":""),tabindex:"0",role:"button","aria-label":(done?"Lit: ":nxt?"Next: ":"")+String(q.title||"Untitled")+", "+num(q.xp)+" XP"});
    if(done) g.appendChild(sv("circle",{cx:x,cy:y,r:q.kind==="milestone"?R*3:R*2.1,"class":"glow",filter:"url(#gl-"+sid+")"}));
    if(nxt) g.appendChild(sv("circle",{cx:x,cy:y,r:q.kind==="milestone"?R*2.3:R*1.9,"class":"beacon"}));
    var fill="url(#"+(done?"on-":"off-")+sid+")";
    if(q.kind==="milestone"){
      if(done&&HAS["sigil-on"]) g.appendChild(sv("image",{href:"sigil-on.jpg",x:(a.x-R*2.2).toFixed(1),y:(a.y-R*2.2).toFixed(1),width:(R*4.4).toFixed(1),height:(R*4.4).toFixed(1),"class":"medal"}));
      else g.appendChild(sv("path",{d:starPath(a.x,a.y,R*2.1,R*0.8),"class":"core",fill:fill}));
    } else if(q.kind==="book") g.appendChild(sv("rect",{x:(a.x-R*0.9).toFixed(1),y:(a.y-R*0.9).toFixed(1),width:(R*1.8).toFixed(1),height:(R*1.8).toFixed(1),transform:"rotate(45 "+x+" "+y+")","class":"core",fill:fill}));
    else g.appendChild(sv("circle",{cx:x,cy:y,r:R.toFixed(1),"class":"core",fill:fill}));
    g.appendChild(sv("circle",{cx:x,cy:y,r:(q.kind==="milestone"?R*2.5:R*1.7).toFixed(1),"class":"ring"}));
    var lb=sv("text",{x:x,y:(a.y+(q.kind==="milestone"?R*2.2:R)+(big?13:10)).toFixed(1),"class":"lab"}); lb.textContent=shortOf(q); g.appendChild(lb);
    g.appendChild(sv("circle",{cx:x,cy:y,r:big?"22":"15","class":"hit"}));
    g.addEventListener("pointerenter",function(e){tipShow(e,q)});
    g.addEventListener("pointermove",function(e){tipMove(e)});
    g.addEventListener("pointerleave",tipHide);
    g.addEventListener("click",function(){pickStar(q.id)});
    g.addEventListener("keydown",function(e){ if(e.key==="Enter"||e.key===" "){e.preventDefault();pickStar(q.id)} });
    svg.appendChild(g);
  });
  return {svg:svg,count:T.items.length,done:T.items.filter(function(q){return q.done===true}).length,next:T.avail.slice().sort(sortOpen).slice(0,3),branches:T.branches.length};
}
function completeQuest(q,nowDone){
  return write("q:"+q.id,function(){return S.db.doc("quests/"+q.id).update({done:nowDone,doneAt:nowDone?new Date().toISOString():null})}).then(function(ok){ if(ok&&nowDone) gain(q.id,"+"+num(q.xp)+" XP "+AREAS[areaOf(q.area)].label); return ok });
}
/* the open step at the front of each realm, soonest due first */
function renderSteps(P){
  var picks=[]; AREA_KEYS.forEach(function(k){ var a=realmTree(k).avail.slice().sort(sortOpen)[0]; if(a) picks.push(a) });
  if(!picks.length) return;
  var box=el("div",{class:"steps"});
  picks.forEach(function(q){ var k=areaOf(q.area), key="q:"+q.id;
    var go=el("button",{type:"button",id:"step-do-"+q.id,class:"btn",text:"Complete",on:{click:function(){completeQuest(q,true)}}}); if(S.pending[key]) go.disabled=true;
    box.appendChild(el("div",{class:"step"},emblem(k),
      el("span",{class:"label",text:AREAS[k].label+" · "+branchOf(q)}),
      el("button",{type:"button",id:"step-"+q.id,class:"stepname",text:shortOf(q),on:{click:function(){S.realm=k;S.sel=q.id;S.sure=null;render()}}}),
      el("small",{text:String(q.title||"Untitled")+(q.due?" · due "+fmtDate(q.due):"")}),
      el("span",{class:"steprow"},el("span",{class:"xpv",text:num(q.xp)+" XP"}),go)));
  });
  P.appendChild(el("div",{class:"sub nob"},el("span",{class:"label",text:"Next step in each realm"})));
  P.appendChild(box);
}
function renderTree(c){
  var P=$("panel");
  P.appendChild(panelHead("Skill Tree","Circles are quests, diamonds are tomes, great stars are great deeds. Finish one to light it."));
  if(!S.ready.quests){ P.appendChild(el("div",{class:"empty",text:S.offline?"Nothing to show here yet.":"Reading the stars."})); return }
  if(S.realm&&AREAS[S.realm]) renderRealm(P,c,S.realm);
  else{
  renderSteps(P);
  var grid=el("div",{class:"trees"});
  AREA_KEYS.forEach(function(k){
    var con=constellation(k), sl=skillLevel(c.by[k]);
    var bar=el("div",{class:"bar"},el("i")); bar.firstChild.style.width=Math.round(100*(c.by[k]-sl.floor)/(sl.next-sl.floor))+"%";
    var card=el("div",{class:"tree"},art(k,"treeart"),emblem(k),
      el("div",{class:"treehead"},el("div",null,el("h3",{text:AREAS[k].label}),el("small",{text:AREAS[k].desc})),el("span",{class:"sl",title:"Skill level",text:String(sl.l)})),bar);
    if(con.count) card.appendChild(con.svg); else card.appendChild(el("div",{class:"empty",text:"No stars here yet. Add a quest in this realm."}));
    var nx=el("div",{class:"next"},el("span",{class:"label",text:con.done+" of "+con.count+" lit · "+con.branches+" branches"}));
    con.next.forEach(function(q){ nx.appendChild(el("button",{type:"button",id:"next-"+q.id,"class":"ghost nextq",text:shortOf(q)+": "+String(q.title||"Untitled"),on:{click:function(){pickStar(q.id)}}})) });
    nx.appendChild(el("button",{type:"button",id:"enter-"+k,"class":"ghost nextq",style:"color:var(--gold)",text:"Enter "+AREAS[k].label,on:{click:function(){openRealm(k)}}}));
    card.appendChild(nx); grid.appendChild(card);
  });
  P.appendChild(grid);
  }
  var q=S.quests.filter(function(x){return x.id===S.sel})[0];
  if(!q) return;
  var key="q:"+q.id, done=q.done===true, kinds={quest:"Quest",book:"Tome",milestone:"Great deed"}, meta=[kinds[q.kind]||"Quest",AREAS[areaOf(q.area)].label+" / "+branchOf(q),num(q.xp)+" XP"];
  if(q.author) meta.push(String(q.author)); if(q.due&&!done) meta.push("due "+fmtDate(q.due)); if(done) meta.push("lit");
  var act=el("button",{type:"button",id:"sheet-act","class":"btn",text:done?"Mark not done":"Complete",on:{click:function(){
    var nowDone=!done;
    write(key,function(){return S.db.doc("quests/"+q.id).update({done:nowDone,doneAt:nowDone?new Date().toISOString():null})}).then(function(ok){ if(ok&&nowDone) gain(q.id,"+"+num(q.xp)+" XP "+AREAS[areaOf(q.area)].label) });
  }}});
  if(S.pending[key]) act.disabled=true;
  $("sheetslot").appendChild(el("div",{class:"sheet",role:"region","aria-label":"Selected star"},
    el("div",{class:"t"},el("span",{class:"sheetword",text:shortOf(q)}),el("b",{text:String(q.title||"Untitled")}),el("small",{text:meta.join(" · ")})),
    el("div",{class:"acts"},act,
      removeBtn(key,function(){S.sel=null; return S.db.doc("quests/"+q.id).delete()}),
      el("button",{type:"button",id:"sheet-close","class":"ghost",text:"Close",on:{click:function(){S.sel=null;render()}}}))));
}
function countsFor(kind){
  if(kind==="tree"){var lit=0; S.quests.forEach(function(q){if(q.done===true)lit++}); return lit+"/"+S.quests.length}
  if(kind==="daily"){var d=0; S.habits.forEach(function(h){if((h.days||{})[today()]===true)d++}); return d+"/"+S.habits.length}
  if(kind==="income") return String(S.income.length);
  if(kind==="chron"){var sg=sigils(compute()),u=0; sg.forEach(function(x){if(x[2])u++}); return u+"/"+sg.length}
  var open=0; S.quests.forEach(function(q){if(q.kind===kind&&q.done!==true)open++}); return String(open);
}
function renderTabs(){
  var box=$("tabs"); box.textContent="";
  TABS.forEach(function(t){
    box.appendChild(el("button",{type:"button",role:"tab",id:"tab-"+t[0],"aria-selected":S.tab===t[0]?"true":"false",on:{click:function(){
      S.tab=t[0]; S.realm=null; S.sure=null; try{localStorage.setItem("sheet-tab",S.tab)}catch(e){} render();
    }}},t[1],el("span",{class:"c",text:countsFor(t[0])})));
  });
}
function removeBtn(key,doDelete){
  var sure=S.sure===key;
  return el("button",{type:"button",class:"ghost"+(sure?" sure":""),text:sure?"Confirm remove":"Remove",on:{click:function(){
    if(S.sure!==key){S.sure=key;render();return}
    S.sure=null; write("del:"+key,doDelete);
  }}});
}
function questRow(q){
  var key="q:"+q.id;
  var cb=el("input",{type:"checkbox",id:"cb-"+q.id,"aria-label":"Done: "+String(q.title||"")});
  cb.checked=q.done===true; cb.disabled=!!S.pending[key];
  cb.addEventListener("change",function(){
    var nowDone=cb.checked;
    write(key,function(){return S.db.doc("quests/"+q.id).update({done:nowDone,doneAt:nowDone?new Date().toISOString():null})}).then(function(ok){
      if(ok&&nowDone) gain(q.id,"+"+num(q.xp)+" XP "+AREAS[areaOf(q.area)].label);
    });
  });
  var sub=[];
  if(q.kind==="book"&&q.author) sub.push(String(q.author));
  if(q.kind!=="book") sub.push(AREAS[areaOf(q.area)].label);
  if(q.note) sub.push(String(q.note));
  var chips=el("span",{style:"display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end"});
  if(q.due&&q.done!==true) chips.appendChild(el("span",{class:"chip due",text:fmtDate(q.due)}));
  if(q.suggested===true&&q.done!==true) chips.appendChild(el("span",{class:"chip",text:"suggested"}));
  chips.appendChild(el("span",{class:"xpv",text:num(q.xp)+" XP"}));
  return el("li",{class:"row"+(q.done===true?" done":"")},cb,
    el("div",{class:"t"},el("b",{text:String(q.title||"Untitled")}),el("small",{text:[shortOf(q),branchOf(q)].concat(sub).join(" · ")})),
    chips,
    removeBtn(key,function(){return S.db.doc("quests/"+q.id).delete()}));
}
function sortOpen(a,b){
  var ad=a.due||"9999", bd=b.due||"9999"; if(ad!==bd) return ad<bd?-1:1;
  return num(a.order)-num(b.order) || String(a.title).localeCompare(String(b.title));
}
function addQuestForm(kind){
  var isBook=kind==="book";
  var title=el("input",{type:"text",id:"add-title-"+kind,placeholder:isBook?"Tome title":kind==="milestone"?"New great deed":"New quest",required:true,maxlength:"160","aria-label":"Title"});
  var author=isBook?el("input",{type:"text",id:"add-author",class:"grow",placeholder:"Author",maxlength:"120","aria-label":"Author"}):null;
  var area=el("select",{id:"add-area-"+kind,"aria-label":"Stat"}); AREA_KEYS.forEach(function(k){area.appendChild(el("option",{value:k,text:AREAS[k].label}))});
  var xp=el("select",{id:"add-xp-"+kind,"aria-label":"Experience points"});
  (kind==="milestone"?[300,500,800,1500]:isBook?[100,150]:[10,25,50,100]).forEach(function(v){xp.appendChild(el("option",{value:String(v),text:v+" XP"}))});
  var due=(!isBook)?el("input",{type:"date",id:"add-due-"+kind,"aria-label":"Due date"}):null;
  var word=el("input",{type:"text",id:"add-word-"+kind,class:"grow",placeholder:"One word",maxlength:"14","aria-label":"One-word label"});
  var branch=el("input",{type:"text",id:"add-branch-"+kind,class:"grow",placeholder:isBook?"Branch (Reading)":"Branch",maxlength:"16","aria-label":"Branch"});
  var f=el("form",{class:"add",id:"add-"+kind},title,author,word,branch,area,xp,due,el("button",{type:"submit",text:"Add"}));
  f.addEventListener("submit",function(ev){
    ev.preventDefault(); var tt=title.value.trim(); if(!tt) return;
    var doc={kind:kind,title:tt,area:area.value,xp:Number(xp.value),done:false,doneAt:null,order:Date.now()};
    if(author&&author.value.trim()) doc.author=author.value.trim();
    if(word.value.trim()) doc.short=word.value.trim().split(/\s+/)[0];
    doc.branch=branch.value.trim()||(isBook?"Reading":"Path");
    if(due&&due.value) doc.due=due.value;
    write("add:"+kind,function(){return S.db.collection("quests").add(doc)}).then(function(ok){ if(ok){title.value=""; word.value=""; if(author)author.value=""; if(due)due.value=""; title.focus()} });
  });
  return f;
}
function panelHead(h,p){return el("header",null,el("h2",{text:h}),el("p",{text:p}))}
function renderQuestPanel(kind){
  var P=$("panel"), names={quest:["Quests","Errands across the five realms. Each one raises a skill."],milestone:["Great Deeds","The feats that change the map. Worth the most."],book:["Tomes","Finish a tome to bank its lore."]};
  P.appendChild(panelHead(names[kind][0],names[kind][1]));
  var items=S.quests.filter(function(q){return q.kind===kind});
  var open=items.filter(function(q){return q.done!==true}).sort(sortOpen);
  var done=items.filter(function(q){return q.done===true}).sort(function(a,b){return String(b.doneAt||"").localeCompare(String(a.doneAt||""))});
  if(!S.ready.quests) P.appendChild(el("div",{class:"empty",text:S.offline?"Nothing to show here yet.":"Loading your sheet."}));
  else if(!items.length) P.appendChild(el("div",{class:"empty",text:"Nothing here yet. Add the first one below."}));
  else{
    if(kind==="quest"){
      AREA_KEYS.forEach(function(k){
        var g=open.filter(function(q){return areaOf(q.area)===k}); if(!g.length) return;
        P.appendChild(el("div",{class:"group"},el("span",{class:"label",text:AREAS[k].label+" · "+AREAS[k].desc})));
        var ul=el("ul",{class:"list"}); g.forEach(function(q){ul.appendChild(questRow(q))}); P.appendChild(ul);
      });
      if(!open.length) P.appendChild(el("div",{class:"empty",text:"Every quest is done. Add the next one."}));
    }else{
      var ul=el("ul",{class:"list"}); open.forEach(function(q){ul.appendChild(questRow(q))}); P.appendChild(ul);
      if(!open.length) P.appendChild(el("div",{class:"empty",text:"All done here."}));
    }
    if(done.length){
      var dl=el("ul",{class:"list"}); done.forEach(function(q){dl.appendChild(questRow(q))});
      P.appendChild(el("details",{class:"donebox",id:"done-"+kind},el("summary",{text:"Done ("+done.length+")"}),dl));
    }
  }
  P.appendChild(addQuestForm(kind));
}
function renderDaily(){
  var P=$("panel"); P.appendChild(panelHead("Daily Rites","Mark what you kept today. Each day counts once."));
  if(!S.ready.habits) P.appendChild(el("div",{class:"empty",text:S.offline?"Nothing to show here yet.":"Loading your sheet."}));
  else if(!S.habits.length) P.appendChild(el("div",{class:"empty",text:"No daily habits yet. Add one below."}));
  else{
    var ul=el("ul",{class:"list"}), td=today();
    S.habits.slice().sort(function(a,b){return num(a.order)-num(b.order)}).forEach(function(h){
      var key="h:"+h.id, cb=el("input",{type:"checkbox",id:"hb-"+h.id,"aria-label":"Done today: "+String(h.title||"")});
      cb.checked=(h.days||{})[td]===true; cb.disabled=!!S.pending[key];
      cb.addEventListener("change",function(){
        var on=cb.checked, patch={days:{}}; patch.days[td]=on;
        write(key,function(){return S.db.doc("habits/"+h.id).update(patch)}).then(function(ok){ if(ok&&on) gain(h.id,"+"+num(h.xp)+" XP "+AREAS[areaOf(h.area)].label) });
      });
      var dots=el("span",{class:"days",title:"Last 7 days"}); for(var i=6;i>=0;i--) dots.appendChild(el("i",{class:(h.days||{})[dayOffset(i)]===true?"on":""}));
      var st=streak(h), total=habitDays(h);
      ul.appendChild(el("li",{class:"row"},cb,
        el("div",{class:"t"},el("b",{text:String(h.title||"Untitled")}),el("small",{text:AREAS[areaOf(h.area)].label+" · "+(st?st+"-day streak":"no streak yet")+" · "+total+" day"+(total===1?"":"s")+" total"})),
        el("span",{style:"display:flex;gap:10px;align-items:center"},dots,el("span",{class:"xpv",text:num(h.xp)+" XP"})),
        removeBtn(key,function(){return S.db.doc("habits/"+h.id).delete()})));
    });
    P.appendChild(ul);
  }
  var title=el("input",{type:"text",id:"add-habit-title",placeholder:"New daily habit",required:true,maxlength:"120","aria-label":"Habit"});
  var area=el("select",{id:"add-habit-area","aria-label":"Stat"}); AREA_KEYS.forEach(function(k){area.appendChild(el("option",{value:k,text:AREAS[k].label}))});
  var xp=el("select",{id:"add-habit-xp","aria-label":"Experience points per day"}); [5,10,15,20].forEach(function(v){xp.appendChild(el("option",{value:String(v),text:v+" XP a day"}))}); xp.value="10";
  var f=el("form",{class:"add",id:"add-habit"},title,area,xp,el("button",{type:"submit",text:"Add"}));
  f.addEventListener("submit",function(ev){ev.preventDefault(); var tt=title.value.trim(); if(!tt) return;
    write("add:habit",function(){return S.db.collection("habits").add({title:tt,area:area.value,xp:Number(xp.value),days:{},order:Date.now()})}).then(function(ok){if(ok){title.value="";title.focus()}});
  });
  P.appendChild(f);
}
function renderIncome(c){
  var P=$("panel"); P.appendChild(panelHead("Treasury","Log coin as it lands. Every $"+DOLLARS_PER_XP+" earned is 1 Fortune XP."));
  var ym=today().slice(0,7), month=0; S.income.forEach(function(e){ if(String(e.date||"").slice(0,7)===ym) month+=num(e.amount) });
  var target=num(S.settings.monthlyTarget);
  var box=el("div",{class:"money"},el("span",{class:"label",text:"This month"}),
    el("span",{class:"big",text:money(month)+(target>0?" of "+money(target):"")}));
  if(target>0){var bar=el("div",{class:"bar"},el("i")); bar.firstChild.style.width=Math.min(100,Math.round(100*month/target))+"%"; box.appendChild(bar)}
  else box.appendChild(el("span",{style:"color:var(--muted)",text:"No monthly target set. Set one below to see progress."}));
  box.appendChild(el("span",{class:"num",style:"color:var(--muted);font-size:13px",text:"All time: "+money(c.earned)}));
  P.appendChild(box);

  var tIn=el("input",{type:"number",id:"target-input",class:"grow",min:"0",step:"50",placeholder:"Monthly target in dollars","aria-label":"Monthly target in dollars"});
  if(target>0) tIn.value=String(target);
  var tf=el("form",{class:"add",id:"target-form"},tIn,el("button",{type:"submit",text:"Set target"}));
  tf.addEventListener("submit",function(ev){ev.preventDefault(); var v=Math.max(0,num(tIn.value));
    write("target",function(){return S.db.doc("meta/settings").set(Object.assign({},S.settings,{monthlyTarget:v}))}).then(function(ok){if(ok)toast("Target saved")});
  });
  P.appendChild(tf);

  if(!S.ready.income) P.appendChild(el("div",{class:"empty",text:S.offline?"Nothing to show here yet.":"Loading your sheet."}));
  else if(!S.income.length) P.appendChild(el("div",{class:"empty",text:"No income logged yet. Add the first payment below."}));
  else{
    var ul=el("ul",{class:"list"});
    S.income.slice().sort(function(a,b){return String(b.date||"").localeCompare(String(a.date||""))}).forEach(function(e){
      var key="i:"+e.id;
      ul.appendChild(el("li",{class:"row"},el("span",{class:"chip",text:fmtDate(e.date)}),
        el("div",{class:"t"},el("b",{text:String(e.source||"Income")})),
        el("span",{class:"xpv",text:money(num(e.amount))}),
        removeBtn(key,function(){return S.db.doc("income/"+e.id).delete()})));
    });
    P.appendChild(ul);
  }
  var amt=el("input",{type:"number",id:"inc-amount",class:"grow",min:"0",step:"0.01",placeholder:"Amount in dollars",required:true,"aria-label":"Amount in dollars"});
  var src=el("input",{type:"text",id:"inc-source",placeholder:"Source, for example Unity or a client",maxlength:"120","aria-label":"Source"});
  var dt=el("input",{type:"date",id:"inc-date","aria-label":"Date received"}); dt.value=today();
  var f=el("form",{class:"add",id:"add-income"},amt,src,dt,el("button",{type:"submit",text:"Log"}));
  f.addEventListener("submit",function(ev){ev.preventDefault(); var a=num(amt.value); if(a<=0) return;
    var doc={amount:a,source:src.value.trim()||"Income",date:dt.value||today(),at:new Date().toISOString()};
    write("add:income",function(){return S.db.collection("income").add(doc)}).then(function(ok){if(ok){amt.value="";src.value="";toast("+"+Math.floor(a/DOLLARS_PER_XP)+" XP Fortune")}});
  });
  P.appendChild(f);
}
function render(){
  var c=compute(); tipHide(); var slot=$("sheetslot"), hadAct=document.activeElement&&slot.contains(document.activeElement)?document.activeElement.id:null; slot.textContent="";
  renderHead(c); renderStats(c); renderTabs();
  var P=$("panel"), active=document.activeElement, keepId=active&&P.contains(active)?active.id:null, keepVal=keepId&&"value" in active?active.value:null;
  var openDone=!!(P.querySelector("details.donebox")&&P.querySelector("details.donebox").open);
  var drafts={}; Array.prototype.forEach.call(P.querySelectorAll("form.add input, form.add select"),function(n){ if(n.id) drafts[n.id]=n.value });
  P.textContent=""; P.setAttribute("aria-labelledby","tab-"+S.tab);
  if(S.tab==="tree") renderTree(c); else if(S.tab==="daily") renderDaily(); else if(S.tab==="income") renderIncome(c); else if(S.tab==="chron") renderChronicle(c); else renderQuestPanel(S.tab);
  Object.keys(drafts).forEach(function(id){var n=$(id); if(n&&P.contains(n)&&id!=="target-input") n.value=drafts[id]});
  var d=P.querySelector("details.donebox"); if(d&&openDone) d.open=true;
  if(keepId){var n=$(keepId); if(n){ if(keepVal!=null&&"value" in n&&n.type!=="checkbox") n.value=keepVal; n.focus(); }}
  if(hadAct){ var ha=$(hadAct); if(ha) ha.focus() }
  if(allReady()){ if(S.lastLevel!=null&&c.level>S.lastLevel) levelUp(c); S.lastLevel=c.level; }
}

/* ---------- realms, chronicle, sigils ---------- */
var ART={},HAS={},lookNow="";
/* the portrait changes at each rank; the aura grows with every level */
function setLook(rank,level){
  var pi=$("portrait"); if(!pi) return; var src=HAS["rank-"+rank]?"rank-"+rank+".jpg":"portrait.jpg";
  if(src!==lookNow){ lookNow=src; pi.src=src }
  var a=Math.min(1,(level-1)/14); pi.style.boxShadow="0 0 "+(14+a*46).toFixed(0)+"px rgba(227,195,118,"+(0.2+a*0.6).toFixed(2)+"),0 0 0 "+(1+Math.round(a*2))+"px rgba(227,195,118,"+(0.5+a*0.5).toFixed(2)+")";
  pi.alt="Portrait: "+RANKS[rank-1][1];
}
function art(k,cls){ return ART[k]?el("img",{class:cls,src:"art-"+k+".jpg",alt:""}):null }
function emblem(k){
  if(HAS["emb-"+k]) return el("span",{class:"emb pic","aria-hidden":"true"},el("img",{src:"emb-"+k+".jpg",alt:""}));
  var d=el("span",{class:"emb","aria-hidden":"true"}); d.innerHTML='<svg viewBox="0 0 48 48">'+EMB[k]+'</svg>'; return d}
function loadAssets(){
  function get(name,done){ var im=new Image(); im.onload=function(){HAS[name]=true; done()}; im.src=name+".jpg" }
  AREA_KEYS.forEach(function(k){ get("art-"+k,function(){ART[k]=true; render()}); get("emb-"+k,render) });
  get("sigil-on",render); get("sigil-off",render);
  [1,2,3,4,5].forEach(function(i){ get("rank-"+i,render) });
  get("bg-sky",function(){ var n=$("bgsky"); n.style.backgroundImage="url(bg-sky.jpg)"; n.classList.add("on") });
  get("bg-coast",function(){ var n=$("bgcoast"), l=$("land"); n.style.backgroundImage="url(bg-coast.jpg)"; n.classList.add("on"); if(l) l.style.display="none" });
  get("header",function(){ var b=$("scene"); if(b){ b.textContent=""; b.appendChild(el("img",{id:"sceneimg",src:"header.jpg",alt:""})) } });
}
function realmTitle(k,l){var t=AREAS[k].titles[0],i; for(i=0;i<TITLE_AT.length;i++) if(l>=TITLE_AT[i]) t=AREAS[k].titles[i]; return t}
function openRealm(k){S.tab="tree"; S.realm=k; S.sel=null; S.sure=null; try{localStorage.setItem("sheet-tab","tree")}catch(e){} render(); var p=$("panel"); if(p&&p.scrollIntoView) p.scrollIntoView({behavior:REDUCED?"auto":"smooth",block:"nearest"})}
function renderRealm(P,c,k){
  var con=constellation(k,true), sl=skillLevel(c.by[k]), A=AREAS[k], nextT=null, i;
  for(i=0;i<TITLE_AT.length;i++) if(TITLE_AT[i]>sl.l){nextT=A.titles[i]+" at skill "+TITLE_AT[i];break}
  var bar=el("div",{class:"bar"},el("i")); bar.firstChild.style.width=Math.round(100*(c.by[k]-sl.floor)/(sl.next-sl.floor))+"%";
  var box=el("div",{class:"realm"},art(k,"realmart"),
    el("div",{class:"realmhead"},emblem(k),
      el("div",{class:"tt"},el("h3",{text:A.label}),el("span",{class:"label",text:A.desc})),
      el("button",{type:"button",id:"realm-back",class:"ghost",text:"All realms",on:{click:function(){S.realm=null;S.sel=null;render()}}})),
    el("p",{class:"flavor",text:A.flavor}),
    el("div",{class:"xprow"},el("span",{class:"label",text:"Skill "+sl.l+" · "+realmTitle(k,sl.l)}),el("span",{class:"num",text:c.by[k].toLocaleString()+" XP. "+(sl.next-c.by[k])+" to skill "+(sl.l+1)+(nextT?". Next title: "+nextT:"")})),
    bar);
  if(con.count) box.appendChild(el("div",{class:"chart3d"},con.svg)); else box.appendChild(el("div",{class:"empty",text:"No stars here yet. Add a quest in this realm from the Quests tab."}));
  box.appendChild(el("span",{class:"label",text:con.done+" of "+con.count+" lit across "+con.branches+" branches. The ringed star is the next step in its branch. Select any star to complete it."}));
  P.appendChild(box);
  var open=S.quests.filter(function(q){return areaOf(q.area)===k&&q.done!==true}).sort(sortOpen);
  if(open.length){ P.appendChild(el("div",{class:"sub"},el("span",{class:"label",text:"Open in this realm"}))); var ul=el("ul",{class:"list"}); open.forEach(function(q){ul.appendChild(questRow(q))}); P.appendChild(ul) }
  var rites=S.habits.filter(function(h){return areaOf(h.area)===k});
  if(rites.length){ P.appendChild(el("div",{class:"sub"},el("span",{class:"label",text:"Daily rites that feed this realm"})));
    var rl=el("ul",{class:"list"}); rites.forEach(function(h){var st=streak(h); rl.appendChild(el("li",{class:"row"},el("span",{class:"chip",text:num(h.xp)+" XP"}),el("div",{class:"t"},el("b",{text:String(h.title||"Untitled")}),el("small",{text:st?st+"-day streak":"no streak yet"})),el("span"),el("span")))}); P.appendChild(rl) }
}
function sigils(c){
  var lit=0,tomes=0,deeds=0,best=0,mastered=false,ym=today().slice(0,7),month=0,target=num(S.settings.monthlyTarget);
  S.quests.forEach(function(q){ if(q.done!==true) return; lit++; if(q.kind==="book") tomes++; if(q.kind==="milestone") deeds++ });
  S.habits.forEach(function(h){best=Math.max(best,streak(h))});
  AREA_KEYS.forEach(function(k){var n=0,d=0; S.quests.forEach(function(q){ if(areaOf(q.area)===k){n++; if(q.done===true)d++} }); if(n>0&&n===d) mastered=true});
  S.income.forEach(function(e){ if(String(e.date||"").slice(0,7)===ym) month+=num(e.amount) });
  return [
    ["First Light","Light one star",lit>=1],["Ten Stars","Light ten stars",lit>=10],
    ["Page Turner","Finish a tome",tomes>=1],["Librarian","Finish five tomes",tomes>=5],
    ["Great Deed","Complete a great deed",deeds>=1],["Kept Faith","Hold a rite for 7 days",best>=7],
    ["Unbroken","Hold a rite for 30 days",best>=30],["First Coin","Log income once",S.income.length>=1],
    ["Full Coffers","Meet the monthly target",target>0&&month>=target],["Realm Mastered","Light every star in one realm",mastered],
    ["Journeyman","Reach level 3",c.level>=3],["Adept","Reach level 6",c.level>=6]
  ];
}
function renderChronicle(c){
  var P=$("panel"); P.appendChild(panelHead("Chronicle","Sigils earned and the record of what has been done."));
  if(!allReady()){ P.appendChild(el("div",{class:"empty",text:S.offline?"Nothing to show here yet.":"Loading your sheet."})); return }
  var ri=0; RANKS.forEach(function(r,i){ if(c.level>=r[0]) ri=i });
  if(HAS["rank-1"]){ P.appendChild(el("div",{class:"sub nob"},el("span",{class:"label",text:"Your look at each rank"})));
    var wd=el("div",{class:"wardrobe"});
    RANKS.forEach(function(r,i){ var on=i<=ri; wd.appendChild(el("div",{class:"look"+(on?" on":"")+(i===ri?" now":"")},HAS["rank-"+(i+1)]?el("img",{src:"rank-"+(i+1)+".jpg",alt:""}):null,el("b",{text:r[1]}),el("small",{text:i===ri?"Current":on?"Earned":"Level "+r[0]}))) });
    P.appendChild(wd); P.appendChild(el("div",{class:"sub"},el("span",{class:"label",text:"Sigils"}))) }
  var grid=el("div",{class:"sigils"});
  sigils(c).forEach(function(x){ var pic=x[2]?"sigil-on":"sigil-off"; grid.appendChild(el("div",{class:"sigil"+(x[2]?" on":"")},HAS[pic]?el("img",{src:pic+".jpg",alt:""}):null,el("span",null,el("b",{text:x[0]}),el("small",{text:x[1]}),el("small",{text:x[2]?"Earned":"Locked"})))) });
  P.appendChild(grid);
  var ev=[], kinds={quest:"Quest",book:"Tome",milestone:"Great deed"};
  S.quests.forEach(function(q){ if(q.done===true) ev.push({d:String(q.doneAt||"").slice(0,10),t:String(q.title||"Untitled"),s:(kinds[q.kind]||"Quest")+" · "+AREAS[areaOf(q.area)].label,v:"+"+num(q.xp)+" XP"}) });
  S.income.forEach(function(e){ ev.push({d:String(e.date||"").slice(0,10),t:String(e.source||"Income"),s:"Coin · Fortune",v:money(num(e.amount))}) });
  ev.sort(function(a,b){return b.d.localeCompare(a.d)});
  P.appendChild(el("div",{class:"sub"},el("span",{class:"label",text:"The record"})));
  if(!ev.length){ P.appendChild(el("div",{class:"empty",text:"Nothing chronicled yet. Finish a quest or log income and it is written here."})); return }
  var ul=el("ul",{class:"list"});
  ev.slice(0,60).forEach(function(e){ ul.appendChild(el("li",{class:"row"},el("span",{class:"chip",text:e.d?fmtDate(e.d):"undated"}),el("div",{class:"t"},el("b",{text:e.t}),el("small",{text:e.s})),el("span",{class:"xpv",text:e.v}),el("span"))) });
  P.appendChild(ul);
}

/* ---------- depth and effects: sky, shoreline, header scene, bursts ---------- */
var REDUCED=false; try{REDUCED=window.matchMedia("(prefers-reduced-motion: reduce)").matches}catch(e){}
function prng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function ridge(rnd,W,H,base,amp,step){var d="M0 "+H+" L0 "+base,i=0,x; for(x=0;x<=W+step;x+=step,i++) d+=" L"+x+" "+(base-amp*(i%2?(0.45+0.55*rnd()):(0.08+0.25*rnd()))).toFixed(1); return d+" L"+(W+step)+" "+H+" Z"}
var sceneKey="";
function drawScene(level,deeds){
  var box=$("scene"); if(!box||HAS.header) return; var key=level+":"+deeds; if(key===sceneKey) return; sceneKey=key;
  var rnd=prng(32117), d=8+40*Math.min(1,(level-1)/14), h='', i, n=Math.min(deeds,12);
  h+='<svg viewBox="0 44 800 156" preserveAspectRatio="xMaxYMax slice"><defs><radialGradient id="mg"><stop offset="0" stop-color="#f1e6c4" stop-opacity=".35"/><stop offset="1" stop-color="#f1e6c4" stop-opacity="0"/></radialGradient><clipPath id="mc"><circle cx="660" cy="90" r="24"/></clipPath></defs>';
  h+='<circle cx="660" cy="90" r="78" fill="url(#mg)"/><circle cx="660" cy="90" r="24" fill="#f1e6c4"/><circle cx="'+(660-d).toFixed(1)+'" cy="86" r="25" fill="#101a36" clip-path="url(#mc)"/>';
  h+='<path d="'+ridge(rnd,800,200,150,46,58)+'" fill="#16244a"/><path d="'+ridge(rnd,800,200,166,32,44)+'" fill="#101a36"/>';
  h+='<rect x="0" y="172" width="800" height="28" fill="#0a1226"/>';
  for(i=0;i<5;i++) h+='<rect x="'+(636+i*4)+'" y="'+(176+i*4.5)+'" width="'+(48-i*8)+'" height="1.2" fill="#f1e6c4" opacity="'+(0.5-i*0.08).toFixed(2)+'"/>';
  h+='<path d="M452 172 h34 l-6 7 h-22 Z" fill="#c9d3e8"/><path d="M468 142 v28 h-15 Z M471 148 v22 h11 Z" fill="#e6ecf5" opacity=".85"/>';
  for(i=0;i<n;i++){ var lx=300+i*38, ly=160+(i%3)*4; h+='<circle cx="'+lx+'" cy="'+ly+'" r="7" fill="#e3c376" opacity=".18"/><circle cx="'+lx+'" cy="'+ly+'" r="1.8" fill="#e3c376"/>' }
  box.innerHTML=h+'</svg>';
}
var Sky={g:null,f:null,w:0,h:0,stars:[],parts:[],shoot:null,mx:0,my:0,tx:0,ty:0,next:0,dirty:false};
function initSky(){
  var pi=$("portrait"); if(pi){ pi.onload=function(){pi.hidden=false}; if(!lookNow){ lookNow="portrait.jpg"; pi.src="portrait.jpg" } }
  loadAssets();
  var box=$("sky"), c=$("skyc"), fx=$("fx"); if(!box||!c||!c.getContext) return;
  var rnd=prng(20261214), i;
  box.insertAdjacentHTML("beforeend",'<svg id="land" viewBox="0 0 1200 240" preserveAspectRatio="none"><path d="'+ridge(rnd,1200,240,150,115,74)+'" fill="#0f1a34"/><path d="'+ridge(rnd,1200,240,182,82,56)+'" fill="#0a1328"/><path d="'+ridge(rnd,1200,240,214,52,40)+'" fill="#070d1b"/></svg>');
  Sky.g=c.getContext("2d"); Sky.f=fx&&fx.getContext?fx.getContext("2d"):null;
  [[170,.25,.9],[70,.6,1.3],[26,1,1.9]].forEach(function(L){ for(i=0;i<L[0];i++) Sky.stars.push({x:rnd(),y:rnd(),d:L[1],r:L[2]*(0.5+rnd()*0.7),a:0.35+rnd()*0.6,p:rnd()*6.28,s:0.4+rnd()*1.4,gold:rnd()>0.93}) });
  function size(){ var dpr=Math.min(2,window.devicePixelRatio||1); Sky.w=window.innerWidth; Sky.h=window.innerHeight;
    [c,fx].forEach(function(cv){ if(!cv) return; cv.width=Math.round(Sky.w*dpr); cv.height=Math.round(Sky.h*dpr) });
    Sky.g.setTransform(dpr,0,0,dpr,0,0); if(Sky.f) Sky.f.setTransform(dpr,0,0,dpr,0,0); if(REDUCED) drawSky(0) }
  window.addEventListener("resize",size); size();
  if(REDUCED) return;
  var tilted=null;
  window.addEventListener("pointermove",function(e){ if(Sky.w){Sky.tx=e.clientX/Sky.w-.5; Sky.ty=e.clientY/Sky.h-.5}
    var t=e.pointerType==="mouse"&&e.target&&e.target.closest?e.target.closest("button.stat,.portrait,.chart3d,.step,.look"):null;
    if(tilted&&tilted!==t){tilted.style.transform=""; tilted=null}
    if(t){ var r=t.getBoundingClientRect(), px=(e.clientX-r.left)/r.width-.5, py=(e.clientY-r.top)/r.height-.5;
      var big3=t.classList.contains("chart3d"), amp=big3?7:12;
      t.style.transform="perspective("+(big3?1400:700)+"px) rotateY("+(px*amp).toFixed(1)+"deg) rotateX("+(-py*amp).toFixed(1)+"deg)"+(big3?"":" translateY(-3px)"); tilted=t }
  },{passive:true});
  Sky.next=performance.now()+5000;
  (function loop(t){ if(!document.hidden) drawSky(t); requestAnimationFrame(loop) })(performance.now());
}
function drawSky(t){
  var g=Sky.g,f=Sky.f,w=Sky.w,h=Sky.h,i,s,x,y,sy=window.scrollY||0;
  Sky.mx+=(Sky.tx-Sky.mx)*0.05; Sky.my+=(Sky.ty-Sky.my)*0.05;
  g.clearRect(0,0,w,h);
  for(i=0;i<Sky.stars.length;i++){ s=Sky.stars[i];
    x=((s.x*w-Sky.mx*44*s.d)%w+w)%w; y=((s.y*h-Sky.my*30*s.d-sy*0.14*s.d)%h+h)%h;
    g.globalAlpha=s.a*(REDUCED?1:(0.62+0.38*Math.sin(s.p+t*0.001*s.s)));
    g.fillStyle=s.gold?"#f0d79a":"#d6e2ff"; g.beginPath(); g.arc(x,y,s.r,0,6.283); g.fill(); }
  g.globalAlpha=1;
  if(REDUCED) return;
  if(!Sky.shoot&&t>Sky.next) Sky.shoot={x:Math.random()*w*0.8,y:Math.random()*h*0.35,vx:5+Math.random()*4,vy:2+Math.random()*2,life:1};
  if(Sky.shoot){ s=Sky.shoot; var gr=g.createLinearGradient(s.x,s.y,s.x-s.vx*14,s.y-s.vy*14); gr.addColorStop(0,"rgba(255,255,255,"+s.life.toFixed(2)+")"); gr.addColorStop(1,"rgba(255,255,255,0)");
    g.strokeStyle=gr; g.lineWidth=1.4; g.beginPath(); g.moveTo(s.x,s.y); g.lineTo(s.x-s.vx*14,s.y-s.vy*14); g.stroke();
    s.x+=s.vx; s.y+=s.vy; s.life-=0.018; if(s.life<=0){Sky.shoot=null; Sky.next=t+7000+Math.random()*9000} }
  var bs=$("bgsky"), bc=$("bgcoast"), si=$("sceneimg");
  if(bs) bs.style.transform="translate3d("+(-Sky.mx*18).toFixed(1)+"px,"+(-Sky.my*12-Math.min(sy,1200)*0.015).toFixed(1)+"px,0)";
  if(bc) bc.style.transform="translate3d("+(-Sky.mx*46).toFixed(1)+"px,"+(-Sky.my*16+Math.min(sy,1200)*0.05).toFixed(1)+"px,0)";
  if(si) si.style.transform="scale(1.08) translate3d("+(-Sky.mx*22).toFixed(1)+"px,"+(-Sky.my*8).toFixed(1)+"px,0)";
  var land=$("land"); if(land){ for(i=0;i<land.children.length;i++) land.children[i].style.transform="translateX("+(-Sky.mx*(8+i*12)).toFixed(1)+"px)" }
  if(f&&(Sky.parts.length||Sky.dirty)){ f.clearRect(0,0,w,h); Sky.dirty=Sky.parts.length>0;
    for(i=Sky.parts.length-1;i>=0;i--){ s=Sky.parts[i]; s.x+=s.vx; s.y+=s.vy; s.vy+=0.05; s.life-=0.015; if(s.life<=0){Sky.parts.splice(i,1);continue}
      f.globalAlpha=s.life; f.fillStyle=s.c; f.beginPath(); f.arc(s.x,s.y,s.r,0,6.283); f.fill() }
    f.globalAlpha=1; }
}
function burst(x,y,n){ if(REDUCED||!Sky.f) return; var i,a,v; for(i=0;i<n;i++){ a=Math.random()*6.283; v=1+Math.random()*4.5; Sky.parts.push({x:x,y:y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-1,r:0.8+Math.random()*1.8,life:0.7+Math.random()*0.5,c:Math.random()>0.3?"#f0d79a":"#d6e2ff"}) } Sky.dirty=true }
function gain(id,msg){ toast(msg); var n=$("star-"+id)||$("cb-"+id)||$("hb-"+id)||$("sheet-act"), r=n&&n.getBoundingClientRect?n.getBoundingClientRect():null;
  if(r&&(r.width||r.height)) burst(r.left+r.width/2,r.top+r.height/2,40); else burst(Sky.w/2,Sky.h/2,40) }
function levelUp(c){
  var old=$("levelup"); if(old) old.remove();
  var o=el("button",{type:"button",id:"levelup","aria-label":"Level "+c.level+", "+c.rank+". Dismiss."},el("span",{class:"label",text:"Level reached"}),(lookNow?el("img",{class:"uplook",src:lookNow,alt:""}):null),el("span",{class:"n",text:String(c.level)}),el("span",{class:"r",text:c.rank}));
  function close(){ if(o.parentNode) o.remove() }
  o.addEventListener("click",close); document.body.appendChild(o); setTimeout(close,4200);
  burst(Sky.w/2,Sky.h/2,90); toast("Level "+c.level+". Rank: "+c.rank+".");
}
function tipShow(e,q){ if(e.pointerType&&e.pointerType!=="mouse") return; var t=$("tip"), kinds={quest:"Quest",book:"Tome",milestone:"Great deed"}; t.textContent="";
  t.appendChild(el("b",{text:String(q.title||"Untitled")})); t.appendChild(el("small",{text:(kinds[q.kind]||"Quest")+" · "+num(q.xp)+" XP"+(q.done===true?" · lit":"")+(q.due&&q.done!==true?" · due "+fmtDate(q.due):"")})); t.hidden=false; tipMove(e) }
function tipMove(e){ var t=$("tip"); if(t.hidden) return; var x=Math.min(e.clientX+14,window.innerWidth-250), y=e.clientY+16; if(y>window.innerHeight-70) y=e.clientY-58; t.style.left=Math.max(8,x)+"px"; t.style.top=y+"px" }
function tipHide(){ var t=$("tip"); if(t) t.hidden=true }


/* ---------- data: hosted Postgres, reached through password-checked database functions ---------- */
var AUTH="https://ep-odd-base-awm24pbb.neonauth.c-12.us-east-1.aws.neon.tech/neondb/auth";
var API="https://ep-odd-base-awm24pbb.apirest.c-12.us-east-1.aws.neon.tech/neondb/rest/v1";
var KEY="ledger.session", carrier={t:null,exp:0};
function err(code,msg){var e=new Error(msg||code); e.code=code; return e}
/* the API needs a short-lived visitor token on every request; it grants nothing but the right to call the functions below */
async function visitorToken(force){
  if(!force&&carrier.t&&Date.now()<carrier.exp) return carrier.t;
  var r=await fetch(AUTH+"/token/anonymous",{credentials:"omit"}); if(!r.ok) throw err("unavailable");
  var d=await r.json(); if(!d||!d.token) throw err("unavailable");
  carrier.t=d.token; carrier.exp=Date.now()+45*60000; return carrier.t;
}
async function rpc(name,args,retried){
  var t=await visitorToken(retried===true), r;
  try{ r=await fetch(API+"/rpc/"+name,{method:"POST",credentials:"omit",headers:{"Content-Type":"application/json","Authorization":"Bearer "+t},body:JSON.stringify(args||{})}) }
  catch(e){ throw err("unavailable") }
  if(r.status===401&&!retried) return rpc(name,args,true);
  if(!r.ok) throw err("unavailable");
  return r.json();
}
function getTok(){ try{ return localStorage.getItem(KEY)||"" }catch(e){ return S.tok||"" } }
function setTok(t){ S.tok=t||""; try{ if(t) localStorage.setItem(KEY,t); else localStorage.removeItem(KEY) }catch(e){} }
function clearState(){ S.db=null; S.realm=null; S.sel=null; S.quests=[];S.habits=[];S.income=[];S.settings={};S.ready={quests:false,habits:false,income:false};S.lastLevel=null }
async function call(op,args){
  var r=await rpc("ledger_write",{tok:getTok(),op:op,args:args||{}});
  if(r&&r.ok) return r.row;
  if(r&&r.error==="auth"){ setTok(""); clearState(); gate("Your session ended. Enter the password again."); throw err("not_granted") }
  throw err("unavailable");
}
function questFromRow(r){return {id:r.id,kind:r.kind,title:r.title,area:r.area,xp:r.xp,done:r.done===true,doneAt:r.done_at,due:r.due,author:r.author,note:r.note,suggested:r.suggested===true,order:r.ord,short:r.short,branch:r.branch}}
function find(list,id){for(var i=0;i<list.length;i++) if(list[i].id===id) return list[i]; return null}
function drop(name,id){S[name]=S[name].filter(function(x){return x.id!==id})}
function makeDb(){
  return {
    doc:function(path){
      var p=path.split("/"), col=p[0], id=p[1];
      return {
        update:async function(patch){
          if(col==="quests"){
            var a={id:id}; if("done" in patch) a.done=patch.done===true; if("doneAt" in patch) a.done_at=patch.doneAt;
            await call("quest_update",a);
            var q=find(S.quests,id); if(q) Object.assign(q,patch);
          }else if(col==="habits"){
            var day=Object.keys(patch.days)[0], on=patch.days[day]===true;
            await call("habit_day",{id:id,day:day,on:on});
            var h=find(S.habits,id); if(h){ h.days=Object.assign({},h.days); h.days[day]=on }
          }
          render();
        },
        delete:async function(){ await call(col==="quests"?"quest_delete":col==="habits"?"habit_delete":"income_delete",{id:id}); drop(col,id); render() },
        set:async function(obj){ await call("set_target",{value:num(obj.monthlyTarget)}); S.settings=Object.assign({},S.settings,{monthlyTarget:num(obj.monthlyTarget)}); render() }
      };
    },
    collection:function(col){
      return { add:async function(doc){
        var r;
        if(col==="quests"){ r=await call("quest_add",{kind:doc.kind,title:doc.title,area:doc.area,xp:doc.xp,done:doc.done===true,done_at:doc.doneAt||null,due:doc.due||null,author:doc.author||null,note:doc.note||null,suggested:doc.suggested===true,ord:doc.order,short:doc.short||null,branch:doc.branch||null}); S.quests.push(questFromRow(r)) }
        else if(col==="habits"){ r=await call("habit_add",{title:doc.title,area:doc.area,xp:doc.xp,ord:doc.order}); S.habits.push({id:r.id,title:r.title,area:r.area,xp:r.xp,order:r.ord,days:{}}) }
        else if(col==="income"){ r=await call("income_add",{amount:doc.amount,source:doc.source,day:doc.date}); S.income.push({id:r.id,amount:Number(r.amount),source:r.source,date:r.day}) }
        render();
      } };
    }
  };
}
var lastLoad=0;
async function loadAll(){
  var d=await rpc("ledger_load",{tok:getTok()});
  if(!d||!d.ok){ if(d&&d.error==="auth"){ setTok(""); clearState(); gate("Your session ended. Enter the password again."); return false } throw err("unavailable") }
  S.quests=(d.quests||[]).map(questFromRow);
  var byHabit={}; (d.habit_days||[]).forEach(function(x){ (byHabit[x.habit_id]=byHabit[x.habit_id]||{})[x.day]=true });
  S.habits=(d.habits||[]).map(function(h){return {id:h.id,title:h.title,area:h.area,xp:h.xp,order:h.ord,days:byHabit[h.id]||{}}});
  S.income=(d.income||[]).map(function(e){return {id:e.id,amount:Number(e.amount),source:e.source,date:e.day}});
  S.settings={}; (d.settings||[]).forEach(function(s){S.settings[s.key]=s.value});
  S.ready={quests:true,habits:true,income:true}; lastLoad=Date.now();
  if(typeof S.settings.name==="string"&&S.settings.name){ $("who-name").textContent=S.settings.name; document.title=S.settings.name+" | Adventurer's Ledger" }
  notice(""); render(); return true;
}
function gateMsg(m){$("gate-msg").textContent=m||""}
var MSG={bad_password:"That password did not match.",locked:"Too many wrong tries. Wait 10 minutes, then try again.",bad_code:"That setup code did not match.",too_short:"Use a password of 10 or more characters.",already_set:"A password is already set. Enter it below.",needs_setup:"No password is set yet."};
/* show the gate; ask the server whether a password exists to pick the right form */
async function gate(msg){
  $("gate").hidden=false; $("game").hidden=true; gateMsg(msg||""); document.title="Adventurer's Ledger"; $("who-name").textContent="Adventurer";
  $("gate-setup-form").hidden=true; $("gate-login-form").hidden=true; $("gate-intro").textContent="";
  var st;
  try{ st=await rpc("ledger_status",{}) }catch(e){ gateMsg("Could not reach the ledger. Check your connection and reload."); return }
  if(st&&st.needs_setup){ $("gate-intro").textContent="First visit. Enter the setup code and choose the password for this ledger."; $("gate-setup-form").hidden=false }
  else{ $("gate-intro").textContent="Enter the password."; $("gate-login-form").hidden=false; try{$("gate-pw").focus()}catch(e){} }
}
function showGame(){ $("gate").hidden=true; $("game").hidden=false }
async function enter(){
  S.db=makeDb(); showGame(); render();
  try{ await loadAll() }catch(e){ notice("Your saved ledger could not be loaded. Reload to try again.") }
}
async function start(){ if(getTok()) await enter(); else await gate("") }
$("gate-login-form").addEventListener("submit",async function(ev){
  ev.preventDefault(); var pw=$("gate-pw").value; if(!pw) return;
  $("gate-enter").disabled=true; gateMsg("Checking.");
  try{ var r=await rpc("ledger_login",{pw:pw}); $("gate-pw").value="";
    if(r&&r.ok&&r.token){ setTok(r.token); gateMsg(""); await enter() }
    else if(r&&r.error==="needs_setup") await gate("");
    else gateMsg(MSG[r&&r.error]||"That did not work. Try again.");
  }catch(e){ gateMsg("Could not reach the ledger. Check your connection and try again.") }
  $("gate-enter").disabled=false;
});
$("gate-setup-form").addEventListener("submit",async function(ev){
  ev.preventDefault(); var code=$("gate-setup-code").value.trim(), pw=$("gate-new-pw").value, pw2=$("gate-new-pw2").value;
  if(pw!==pw2){ gateMsg("The two passwords do not match."); return }
  if(pw.length<10){ gateMsg(MSG.too_short); return }
  $("gate-set").disabled=true; gateMsg("Saving.");
  try{ var r=await rpc("ledger_setup",{code:code,pw:pw});
    if(r&&r.ok&&r.token){ $("gate-new-pw").value="";$("gate-new-pw2").value="";$("gate-setup-code").value=""; setTok(r.token); gateMsg(""); await enter() }
    else if(r&&r.error==="already_set") await gate(MSG.already_set);
    else gateMsg(MSG[r&&r.error]||"That did not work. Try again.");
  }catch(e){ gateMsg("Could not reach the ledger. Check your connection and try again.") }
  $("gate-set").disabled=false;
});
async function lock(){ var t=getTok(); if(t){ try{ await rpc("ledger_write",{tok:t,op:"logout",args:{}}) }catch(e){} } setTok(""); clearState(); await gate("Locked.") }
$("signout").addEventListener("click",lock);
document.addEventListener("visibilitychange",function(){ if(!document.hidden&&S.db&&Date.now()-lastLoad>60000) loadAll().catch(function(){}) });
initSky(); render(); start();
})();
