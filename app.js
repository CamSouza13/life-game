
(function(){
"use strict";
var AREAS={
  scholar:{label:"Lore",desc:"The Archive: PhD, teaching, reading"},
  founder:{label:"Guildcraft",desc:"The Orbital Guild: Orbital Ecology"},
  explorer:{label:"Wayfaring",desc:"The Northern Reach: 32 North"},
  provider:{label:"Fortune",desc:"The Treasury: jobs and income"},
  maker:{label:"Bardcraft",desc:"The Bard's Hall: film and books"}
};
var AREA_KEYS=Object.keys(AREAS);
var RANKS=[[1,"Apprentice"],[3,"Journeyman"],[6,"Adept"],[10,"Warden"],[15,"Archmage"]];
var TABS=[["tree","Skill Tree"],["quest","Quests"],["milestone","Great Deeds"],["book","Tomes"],["daily","Daily Rites"],["income","Treasury"]];
var XP_PER_LEVEL=60, DOLLARS_PER_XP=20;

var S={quests:[],habits:[],income:[],settings:{},ready:{quests:false,habits:false,income:false},
       db:null,offline:false,tab:"tree",sel:null,lastLevel:null,pending:{},sure:null,slow:false};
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
}
function renderStats(c){
  var box=$("stats"), max=1; AREA_KEYS.forEach(function(k){max=Math.max(max,c.by[k])});
  box.textContent="";
  AREA_KEYS.forEach(function(k){
    var bar=el("div",{class:"bar"},el("i")); bar.firstChild.style.width=Math.round(100*c.by[k]/max)+"%";
    box.appendChild(el("div",{class:"stat"},el("span",{class:"label",text:AREAS[k].label}),el("span",{class:"v",text:c.by[k].toLocaleString()}),bar,el("span",{class:"d",text:AREAS[k].desc})));
  });
}
/* ---------- skill tree ---------- */
var NS="http://www.w3.org/2000/svg";
function sv(tag,attrs){var n=document.createElementNS(NS,tag),k; for(k in attrs) n.setAttribute(k,attrs[k]); return n}
function hash(s){var h=2166136261,i; for(i=0;i<s.length;i++){h^=s.charCodeAt(i); h=Math.imul(h,16777619)} return (h>>>0)/4294967295}
function skillLevel(xp){var l=1+Math.floor(Math.sqrt(xp/25)); return {l:l,floor:25*(l-1)*(l-1),next:25*l*l}}
function starPath(cx,cy,R,r){var p="",i,a,rad; for(i=0;i<8;i++){rad=i%2?r:R; a=Math.PI/4*i-Math.PI/2; p+=(i?"L":"M")+(cx+rad*Math.cos(a)).toFixed(1)+" "+(cy+rad*Math.sin(a)).toFixed(1)} return p+"Z"}
function pickStar(id){S.sel=id; S.sure=null; render()}
function constellation(k){
  var rank={quest:0,book:1,milestone:2};
  var items=S.quests.filter(function(q){return areaOf(q.area)===k});
  items.sort(function(a,b){return (rank[a.kind]||0)-(rank[b.kind]||0) || num(a.order)-num(b.order)});
  var lower=items.filter(function(q){return q.kind!=="milestone"}), tops=items.filter(function(q){return q.kind==="milestone"});
  var rows=[],pat=[1,2,3,2,3],i=0,p=0,n;
  while(i<lower.length){n=Math.min(pat[p%pat.length],lower.length-i); rows.push(lower.slice(i,i+n)); i+=n; p++}
  for(i=0;i<tops.length;i+=2) rows.push(tops.slice(i,i+2));
  var W=300,gap=56,padB=28,padT=30,H=Math.max(180,padT+padB+gap*Math.max(0,rows.length-1)),pts=[];
  rows.forEach(function(r,ri){r.forEach(function(q,ci){
    pts.push({q:q,row:ri,x:W*(ci+1)/(r.length+1)+(hash(q.id+"x")-.5)*38,y:H-padB-ri*gap+(hash(q.id+"y")-.5)*18});
  })});
  var svg=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"sky",role:"group","aria-label":AREAS[k].label+" constellation"});
  pts.forEach(function(a){
    if(a.row===0) return; var best=null,bd=1e9;
    pts.forEach(function(b){ if(b.row!==a.row-1) return; var d=Math.abs(b.x-a.x); if(d<bd){bd=d;best=b} });
    if(best) svg.appendChild(sv("line",{x1:a.x.toFixed(1),y1:a.y.toFixed(1),x2:best.x.toFixed(1),y2:best.y.toFixed(1),"class":"edge"+(a.q.done===true&&best.q.done===true?" lit":"")}));
  });
  pts.forEach(function(a){
    var q=a.q, done=q.done===true, x=a.x.toFixed(1), y=a.y.toFixed(1);
    var g=sv("g",{id:"star-"+q.id,"class":"node "+q.kind+(done?" done":"")+(S.sel===q.id?" sel":""),tabindex:"0",role:"button","aria-label":(done?"Lit: ":"")+String(q.title||"Untitled")+", "+num(q.xp)+" XP"});
    var t=sv("title",{}); t.textContent=String(q.title||"Untitled"); g.appendChild(t);
    if(done) g.appendChild(sv("circle",{cx:x,cy:y,r:q.kind==="milestone"?22:12,"class":"glow"}));
    if(q.kind==="milestone") g.appendChild(sv("path",{d:starPath(a.x,a.y,12,4.6),"class":"core"}));
    else if(q.kind==="book") g.appendChild(sv("rect",{x:(a.x-4.5).toFixed(1),y:(a.y-4.5).toFixed(1),width:"9",height:"9",transform:"rotate(45 "+x+" "+y+")","class":"core"}));
    else g.appendChild(sv("circle",{cx:x,cy:y,r:"5","class":"core"}));
    g.appendChild(sv("circle",{cx:x,cy:y,r:"17","class":"hit"}));
    g.addEventListener("click",function(){pickStar(q.id)});
    g.addEventListener("keydown",function(e){ if(e.key==="Enter"||e.key===" "){e.preventDefault();pickStar(q.id)} });
    svg.appendChild(g);
  });
  var open=items.filter(function(q){return q.done!==true&&q.kind==="quest"}).sort(sortOpen).slice(0,3);
  return {svg:svg,count:items.length,done:items.filter(function(q){return q.done===true}).length,next:open};
}
function renderTree(c){
  var P=$("panel");
  P.appendChild(panelHead("Skill Tree","Circles are quests, diamonds are tomes, great stars are great deeds. Finish one to light it."));
  if(!S.ready.quests){ P.appendChild(el("div",{class:"empty",text:S.offline?"Nothing to show here yet.":"Reading the stars."})); return }
  var grid=el("div",{class:"trees"});
  AREA_KEYS.forEach(function(k){
    var con=constellation(k), sl=skillLevel(c.by[k]);
    var bar=el("div",{class:"bar"},el("i")); bar.firstChild.style.width=Math.round(100*(c.by[k]-sl.floor)/(sl.next-sl.floor))+"%";
    var card=el("div",{class:"tree"},
      el("div",{class:"treehead"},el("div",null,el("h3",{text:AREAS[k].label}),el("small",{text:AREAS[k].desc})),el("span",{class:"sl",title:"Skill level",text:String(sl.l)})),bar);
    if(con.count) card.appendChild(con.svg); else card.appendChild(el("div",{class:"empty",text:"No stars here yet. Add a quest in this realm."}));
    var nx=el("div",{class:"next"},el("span",{class:"label",text:con.done+" of "+con.count+" lit"}));
    con.next.forEach(function(q){ nx.appendChild(el("button",{type:"button",id:"next-"+q.id,"class":"ghost nextq",text:String(q.title||"Untitled"),on:{click:function(){pickStar(q.id)}}})) });
    card.appendChild(nx); grid.appendChild(card);
  });
  P.appendChild(grid);
  var q=S.quests.filter(function(x){return x.id===S.sel})[0];
  if(!q) return;
  var key="q:"+q.id, done=q.done===true, kinds={quest:"Quest",book:"Tome",milestone:"Great deed"}, meta=[kinds[q.kind]||"Quest",AREAS[areaOf(q.area)].label,num(q.xp)+" XP"];
  if(q.author) meta.push(String(q.author)); if(q.due&&!done) meta.push("due "+fmtDate(q.due)); if(done) meta.push("lit");
  var act=el("button",{type:"button",id:"sheet-act","class":"btn",text:done?"Mark not done":"Complete",on:{click:function(){
    var nowDone=!done;
    write(key,function(){return S.db.doc("quests/"+q.id).update({done:nowDone,doneAt:nowDone?new Date().toISOString():null})}).then(function(ok){ if(ok&&nowDone) toast("+"+num(q.xp)+" XP "+AREAS[areaOf(q.area)].label) });
  }}});
  if(S.pending[key]) act.disabled=true;
  P.appendChild(el("div",{class:"sheet",role:"region","aria-label":"Selected star"},
    el("div",{class:"t"},el("b",{text:String(q.title||"Untitled")}),el("small",{text:meta.join(" · ")})),
    el("div",{class:"acts"},act,
      removeBtn(key,function(){S.sel=null; return S.db.doc("quests/"+q.id).delete()}),
      el("button",{type:"button",id:"sheet-close","class":"ghost",text:"Close",on:{click:function(){S.sel=null;render()}}}))));
}
function countsFor(kind){
  if(kind==="tree"){var lit=0; S.quests.forEach(function(q){if(q.done===true)lit++}); return lit+"/"+S.quests.length}
  if(kind==="daily"){var d=0; S.habits.forEach(function(h){if((h.days||{})[today()]===true)d++}); return d+"/"+S.habits.length}
  if(kind==="income") return String(S.income.length);
  var open=0; S.quests.forEach(function(q){if(q.kind===kind&&q.done!==true)open++}); return String(open);
}
function renderTabs(){
  var box=$("tabs"); box.textContent="";
  TABS.forEach(function(t){
    box.appendChild(el("button",{type:"button",role:"tab",id:"tab-"+t[0],"aria-selected":S.tab===t[0]?"true":"false",on:{click:function(){
      S.tab=t[0]; S.sure=null; try{localStorage.setItem("sheet-tab",S.tab)}catch(e){} render();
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
      if(ok&&nowDone) toast("+"+num(q.xp)+" XP "+AREAS[areaOf(q.area)].label);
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
    el("div",{class:"t"},el("b",{text:String(q.title||"Untitled")}),sub.length?el("small",{text:sub.join(" · ")}):null),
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
  var f=el("form",{class:"add",id:"add-"+kind},title,author,area,xp,due,el("button",{type:"submit",text:"Add"}));
  f.addEventListener("submit",function(ev){
    ev.preventDefault(); var tt=title.value.trim(); if(!tt) return;
    var doc={kind:kind,title:tt,area:area.value,xp:Number(xp.value),done:false,doneAt:null,order:Date.now()};
    if(author&&author.value.trim()) doc.author=author.value.trim();
    if(due&&due.value) doc.due=due.value;
    write("add:"+kind,function(){return S.db.collection("quests").add(doc)}).then(function(ok){ if(ok){title.value=""; if(author)author.value=""; if(due)due.value=""; title.focus()} });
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
        write(key,function(){return S.db.doc("habits/"+h.id).update(patch)}).then(function(ok){ if(ok&&on) toast("+"+num(h.xp)+" XP "+AREAS[areaOf(h.area)].label) });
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
  var c=compute();
  renderHead(c); renderStats(c); renderTabs();
  var P=$("panel"), active=document.activeElement, keepId=active&&P.contains(active)?active.id:null, keepVal=keepId&&"value" in active?active.value:null;
  var openDone=!!(P.querySelector("details.donebox")&&P.querySelector("details.donebox").open);
  var drafts={}; Array.prototype.forEach.call(P.querySelectorAll("form.add input, form.add select"),function(n){ if(n.id) drafts[n.id]=n.value });
  P.textContent=""; P.setAttribute("aria-labelledby","tab-"+S.tab);
  if(S.tab==="tree") renderTree(c); else if(S.tab==="daily") renderDaily(); else if(S.tab==="income") renderIncome(c); else renderQuestPanel(S.tab);
  Object.keys(drafts).forEach(function(id){var n=$(id); if(n&&P.contains(n)&&id!=="target-input") n.value=drafts[id]});
  var d=P.querySelector("details.donebox"); if(d&&openDone) d.open=true;
  if(keepId){var n=$(keepId); if(n){ if(keepVal!=null&&"value" in n&&n.type!=="checkbox") n.value=keepVal; n.focus(); }}
  if(allReady()){ if(S.lastLevel!=null&&c.level>S.lastLevel) toast("Level "+c.level+". Rank: "+c.rank+"."); S.lastLevel=c.level; }
}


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
function clearState(){ S.db=null; S.quests=[];S.habits=[];S.income=[];S.settings={};S.ready={quests:false,habits:false,income:false};S.lastLevel=null }
async function call(op,args){
  var r=await rpc("ledger_write",{tok:getTok(),op:op,args:args||{}});
  if(r&&r.ok) return r.row;
  if(r&&r.error==="auth"){ setTok(""); clearState(); gate("Your session ended. Enter the password again."); throw err("not_granted") }
  throw err("unavailable");
}
function questFromRow(r){return {id:r.id,kind:r.kind,title:r.title,area:r.area,xp:r.xp,done:r.done===true,doneAt:r.done_at,due:r.due,author:r.author,note:r.note,suggested:r.suggested===true,order:r.ord}}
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
        if(col==="quests"){ r=await call("quest_add",{kind:doc.kind,title:doc.title,area:doc.area,xp:doc.xp,done:doc.done===true,done_at:doc.doneAt||null,due:doc.due||null,author:doc.author||null,note:doc.note||null,suggested:doc.suggested===true,ord:doc.order}); S.quests.push(questFromRow(r)) }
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
function paintSky(){
  var seed=20261214; function rnd(){ seed|=0; seed=seed+0x6D2B79F5|0; var t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296 }
  var s=[],i; for(i=0;i<150;i++){ s.push((rnd()*100).toFixed(2)+"vw "+(rnd()*100).toFixed(2)+"vh 0 "+(rnd()>0.85?"1px":"0")+" rgba(214,226,255,"+(0.25+rnd()*0.6).toFixed(2)+")") }
  var n=$("stars"); if(n) n.style.boxShadow=s.join(",");
}
paintSky(); render(); start();
})();
