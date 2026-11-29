/* Darts: scorebord-app. Toestand, spraak, wedstrijdverloop, schermen en bediening. Het rekenwerk staat in logic.js. */
(function(){
"use strict";
var $=function(id){ return document.getElementById(id); };
function esc(s){ return String(s).replace(/[&<>"']/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function num(x){ return x.toFixed(1).replace(".",","); }

var L=window.DartLogic; /* uit logic.js */

/* ---------- opslag ---------- */
var KEY="darts-state";
function load(){
  var g=null; try{ g=JSON.parse(localStorage.getItem(KEY)||"null"); }catch(e){}
  if(!g||typeof g!=="object") g={};
  if(!g.roster||!g.roster.length){ g.roster=["Stijn","Ramon"]; g.sel=["Stijn","Ramon"]; }
  if(!g.sel) g.sel=g.roster.slice(0,2);
  if(!g.variant) g.variant="501";
  if(g.doubleOut===undefined) g.doubleOut=true;
  if(!g.legsToWin) g.legsToWin=1;
  if(g.atcSkip===undefined) g.atcSkip=true;
  if(g.input!=="darts") g.input="calc";
  if(g.speak===undefined) g.speak=true;
  if(g.sound===undefined) g.sound=true;
  if(g.keys===undefined) g.keys=true;
  if(g.listen!=="tap") g.listen="cont";
  if(!g.codeword) g.codeword="check";
  g.stats=g.stats||{}; g.h2h=g.h2h||{}; g.history=g.history||[];
  return g;
}
function save(){ try{ localStorage.setItem(KEY,JSON.stringify(G)); }catch(e){} }

var G=load(), root=$("root"), view="setup", prevView="setup", kp={buf:"",mod:1,darts:[],terms:[],pre:1}, confirmStop=false, confirmReset=false, editH2h=false, wl=null;
var ARROW='<svg class="arrow" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 0l8 5-8 5z" fill="currentColor"/></svg>';
var RULES=[
  ["301 en 501",["Iedereen begint op 301 of 501 en gooit om de beurt drie pijlen.","Wat je gooit gaat van je totaal af.","Dubbel uit: je laatste pijl is een dubbel of de bullseye en brengt je precies op nul.","Gooi je te veel, houd je 1 over of eindig je niet op een dubbel, dan is de beurt kapot en blijf je staan.","Wie het eerst op nul staat wint de leg."]],
  ["1 tot en met 20",["Gooi de getallen 1 tot en met 20 op volgorde.","Enkel is één verder, dubbel twee, triple drie.","Na de 20 volgt de bull: twee keer de bull of één keer de bullseye.","Wie het eerst rond is wint."]],
  ["Invoeren",["Alleen een getal en dan OK is je beurttotaal: 85, OK.","Losse pijlen tel je op met plus: 20 + 5 + 1. De app rekent mee.","Dubbel of Triple tik je voor of na het getal: Triple 20 of 20 Triple.","De bull is 25, de bullseye 50 of Dubbel 25.","Na drie pijlen, bij kapot of als je uit bent boekt hij vanzelf.","Liever elk vak aantikken? Menu, Invoer, bordvakken."]],
  ["Spraak",["Werkt alleen als gewone webpagina in Chrome, niet binnen de Claude-app.","Tik op Mic en zeg het codewoord, dan de score: check 52.","Of drie losse pijlen: check triple 5, 16, tops.","Score leest de stand voor, finish de uitgooi.","Check herstel draait de laatste beurt terug, check volgende start de volgende leg.","Bij 1 tot en met 20: check raak, mis, dubbel."]]
];

function st(name){ var s=G.stats[name]; if(!s) s=G.stats[name]={x01:{matches:0,wins:0,legs:0,legWins:0,darts:0,points:0,f9p:0,f9d:0,hi:0,n180:0,n140:0,n100:0,n60:0,busts:0,hiOut:0,best301:0,best501:0,finCh:0},atc:{games:0,wins:0,legs:0,legWins:0,darts:0,hits:0,dbl:0,tpl:0,best:0}}; return s; }
function pairKey(a,b){ return a<b?a+"|"+b:b+"|"+a; }
function h2h(a,b){ var o=G.h2h[pairKey(a,b)]||{}; return [o[a]||0,o[b]||0]; }
function kpReset(){ kp.buf=""; kp.mod=1; kp.darts=[]; kp.terms=[]; kp.pre=1; }
function mode(){ return G.match&&G.match.variant==="atc"?"atc":"x01"; }

/* ---------- geluid en flits ---------- */
var AC=null;
function actx(){ try{ if(!AC) AC=new (window.AudioContext||window.webkitAudioContext)(); if(AC.state==="suspended") AC.resume(); return AC; }catch(e){ return null; } }
function tone(f,t0,dur,type,vol){ var c=actx(), o, g; if(!c) return; o=c.createOscillator(); g=c.createGain(); o.type=type||"sine"; o.frequency.setValueAtTime(f,c.currentTime+t0);
  g.gain.setValueAtTime(0.0001,c.currentTime+t0); g.gain.exponentialRampToValueAtTime(vol||0.2,c.currentTime+t0+0.01); g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+t0+dur);
  o.connect(g); g.connect(c.destination); o.start(c.currentTime+t0); o.stop(c.currentTime+t0+dur+0.05); }
var SFX={
  tick:function(){ tone(660,0,0.07,"triangle",0.15); },
  bust:function(){ tone(196,0,0.3,"sawtooth",0.18); tone(131,0.25,0.5,"sawtooth",0.2); },
  win:function(){ [523,659,784,1047].forEach(function(f,i){ tone(f,i*0.11,0.3,"triangle",0.22); }); tone(1047,0.5,0.8,"triangle",0.25); },
  big:function(){ [392,523,659,784,1047,1319].forEach(function(f,i){ tone(f,i*0.09,0.3,"triangle",0.22); }); }
};
function sfx(n){ if(G.sound&&SFX[n]){ try{ SFX[n](); }catch(e){} } }
var flashT=null;
function flash(kind,title,sub,ms){
  var f=$("flash"); ms=ms||2200; clearTimeout(flashT); f.className="flash "+kind; f.style.setProperty("--ms",ms+"ms");
  $("flashIn").innerHTML="<b>"+esc(title)+"</b>"+(sub?"<span>"+esc(sub)+"</span>":""); void f.offsetWidth; f.className="flash "+kind+" show";
  flashT=setTimeout(function(){ f.className="flash"; },ms);
}

/* ---------- stem en microfoon ---------- */
var HAS_SR=!!(window.SpeechRecognition||window.webkitSpeechRecognition);
var FRAMED=(function(){ try{ return window.self!==window.top; }catch(e){ return true; } })();
var IS_ANDROID=/Android/i.test((window.navigator&&window.navigator.userAgent)||"");
var V={on:false,active:false,speaking:false,seq:0,status:"",heard:"",partial:"",timer:null,spkTimer:null,tapT:null,rec:null,dict:null,dictLang:"nl",pending:false,buf:"",bufT:null,bufN:0,until:0,lastT:"",lastAt:0,keysWere:false};
function backend(){ return V.dict?"dict":(HAS_SR?"sr":null); }
function dictMsg(c){
  if(c==="not_granted") return "Claude mag hier niet luisteren. Sta de microfoon toe voor claude.ai in je browser en zet dictatie aan bij de rechten van deze pagina. (not_granted)";
  if(c==="dismissed") return "Vraag weggeklikt. Tik nogmaals op Mic.";
  if(c==="unavailable") return "De dictatie van Claude is hier niet beschikbaar. Als gewone webpagina in Chrome werkt spraak wel. (unavailable)";
  if(c==="rate_limited") return "Even te druk. Probeer het zo opnieuw.";
  if(c==="no_gesture") return "Tik zelf op Mic om te starten.";
  if(c==="hidden") return "Microfoon gestopt omdat het scherm weg was. Tik op Mic.";
  if(c==="time_limit") return "Na een uur stopt de microfoon vanzelf. Tik op Mic.";
  if(c==="stopped"||c==="viewer_stopped") return "";
  return "De microfoon of de spraakdienst haperde. Tik op Mic."+(c?" ("+c+")":"");
}
function speak(text){
  if(!G.speak||!text||!window.speechSynthesis||!window.SpeechSynthesisUtterance) return;
  try{
    var u=new window.SpeechSynthesisUtterance(text), my=++V.seq, vs=window.speechSynthesis.getVoices()||[], i, pick=null, lg, done;
    for(i=0;i<vs.length;i++){ lg=(vs[i].lang||"").toLowerCase().replace("_","-"); if(lg==="nl-nl"){ pick=vs[i]; break; } if(!pick&&lg.indexOf("nl")===0) pick=vs[i]; }
    u.lang="nl-NL"; if(pick) u.voice=pick; u.rate=1.05;
    V.speaking=true; if(V.rec&&V.active&&!V.dict){ try{ V.rec.abort(); }catch(e1){} }
    done=function(){ if(my!==V.seq) return; clearTimeout(V.spkTimer); V.speaking=false; V.until=Date.now()+350; if(V.on&&!V.dict) restartSoon(); paintVoice(); };
    u.onend=done; u.onerror=done;
    if(window.speechSynthesis.speaking||window.speechSynthesis.pending) window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    clearTimeout(V.spkTimer); V.spkTimer=setTimeout(done,2000+text.length*110);
  }catch(e){ V.speaking=false; }
}
function makeRec(){
  var C=window.SpeechRecognition||window.webkitSpeechRecognition, r=new C();
  r.lang="nl-NL"; r.interimResults=false; r.maxAlternatives=3;
  r.onstart=function(){ V.active=true; paintVoice(); };
  r.onresult=function(e){ var i, j, res, alts, t; if(V.speaking) return;
    for(i=e.resultIndex;i<e.results.length;i++){ res=e.results[i]; if(!res.isFinal) continue; alts=[]; for(j=0;j<res.length;j++) alts.push(res[j].transcript);
      t=String(alts[0]||"").trim().toLowerCase(); if(t&&t===V.lastT&&Date.now()-V.lastAt<1500) continue; /* Android meldt dezelfde zin soms twee keer */
      V.lastT=t; V.lastAt=Date.now(); heard(alts); } };
  r.onerror=function(e){ var c=e&&e.error;
    if(c==="not-allowed"){ V.on=false; V.status=(FRAMED?"Binnen Claude is de microfoon voor deze pagina geblokkeerd, ook met jouw toestemming. Als gewone webpagina in Chrome werkt het wel.":"Geen toegang tot de microfoon. Tik op het slotje in de adresbalk en sta de microfoon toe.")+" (not-allowed)"; bigBoard(false); }
    else if(c==="service-not-allowed"){ V.on=false; V.status="Spraakherkenning staat in deze browser of app uit. In Chrome werkt het wel. (service-not-allowed)"; bigBoard(false); }
    else if(c==="audio-capture"){ V.on=false; V.status="Geen microfoon gevonden. (audio-capture)"; bigBoard(false); }
    else if(c==="network"){ V.status="Spraakherkenning heeft internet nodig. (network)"; }
    else if(c==="language-not-supported"){ V.on=false; V.status="Deze browser verstaat hier geen Nederlands. (language-not-supported)"; bigBoard(false); }
    else if(c==="no-speech"&&G.listen==="tap"){ V.status="Niets gehoord. Tik nogmaals."; }
    paintVoice(); };
  r.onend=function(){ V.active=false; if(G.listen==="tap") V.on=false; else if(V.on&&!V.speaking) restartSoon(); paintVoice(); };
  return r;
}
function restartSoon(){ clearTimeout(V.timer); V.timer=setTimeout(function(){ if(!V.on||V.speaking||V.active||!V.rec) return; try{ V.rec.start(); }catch(e){} },300); }
function micOn(){
  var b=backend(); if(!b) return; V.status="";
  if(b==="dict"){
    V.on=true; clearTimeout(V.tapT);
    V.dict.start(V.dictLang?{language:V.dictLang}:undefined).then(function(){ if(G.listen==="tap"){ clearTimeout(V.tapT); V.tapT=setTimeout(function(){ if(V.on&&!V.buf&&!V.partial){ V.status="Niets gehoord. Tik nogmaals."; micOff(); } },9000); } paintVoice(); },function(err){
      var c=err&&err.code; V.on=false; bigBoard(false);
      if(c==="unavailable"&&V.dictLang){ V.dictLang=null; V.status="Nederlands lukt hier niet. Tik nogmaals op Mic voor de taal van je browser."; } else V.status=dictMsg(c);
      paintVoice(); });
    if(G.listen!=="tap") bigBoard(true); paintVoice(); return;
  }
  try{ if(!V.rec) V.rec=makeRec(); V.rec.continuous=G.listen!=="tap"&&!IS_ANDROID; V.on=true; V.rec.start(); }catch(e){ V.on=false; V.status="De spraakherkenning wilde niet starten. Tik nogmaals op Mic."; }
  if(V.on&&G.listen!=="tap") bigBoard(true); paintVoice();
}
function bigBoard(on){ /* met de microfoon aan is het scherm een scorebord: toetsen weg, cijfers groot */
  if(view!=="play"||!G.match) return;
  if(on&&G.keys){ V.keysWere=true; G.keys=false; save(); render(); }
  else if(!on&&V.keysWere){ V.keysWere=false; G.keys=true; save(); render(); }
}
function micOff(){
  V.on=false; clearTimeout(V.timer); clearTimeout(V.tapT);
  if(V.dict){ try{ V.dict.stop().then(null,function(){}); }catch(e){} }
  else if(V.rec){ try{ V.rec.abort(); }catch(e2){} }
  paintVoice();
}
function piece(t){ /* dictation levert losse stukjes: verzamel tot de zin klaar is */
  if(!t||V.speaking||Date.now()<V.until) return;
  V.buf=(V.buf+t).slice(-240); V.heard=V.buf.trim(); V.bufN=0; clearTimeout(V.bufT); V.bufT=setTimeout(flushBuf,750); paintVoice();
}
function flushBuf(){ var t; if(V.partial&&V.bufN<4){ V.bufN++; V.bufT=setTimeout(flushBuf,450); return; } t=V.buf.trim(); V.buf=""; if(t) heard([t]); if(G.listen==="tap"&&V.dict&&V.on) micOff(); }
function initDictation(){
  try{
    if(!window.claude||typeof window.claude.use!=="function") return;
    V.pending=true;
    window.claude.use("dictation").then(function(d){
      V.pending=false; if(!d){ paintVoice(); return; }
      V.dict=d;
      d.onState(function(e){ V.active=e.state==="listening";
        if(e.state==="idle"){ V.partial=""; if(V.on){ V.on=false; V.status=dictMsg(e.reason); } }
        paintVoice(); });
      d.onPartial(function(e){ V.partial=(e&&e.text)||""; paintVoice(); });
      d.onFinal(function(e){ piece((e&&e.text)||""); });
      paintVoice();
    },function(){ V.pending=false; paintVoice(); });
  }catch(e){ V.pending=false; }
}
function heard(alts){
  var pick=null, err=null, i, p;
  for(i=0;i<alts.length;i++){ p=L.parse(alts[i],{codeword:G.codeword,mode:mode()}); if(!p) continue; if(p.type==="error"){ if(!err) err={p:p,t:alts[i]}; continue; } pick={p:p,t:alts[i]}; break; }
  V.heard=(pick?pick.t:err?err.t:alts[0])||"";
  if(!pick&&!err){ paintVoice(); return; }
  if(!pick){ fail(err.p.msg); return; }
  run(pick.p);
}
function runText(t){
  var p; t=String(t||"").trim(); if(!t) return; p=L.parse(t,{codeword:G.codeword,mode:mode()})||L.parse(G.codeword+" "+t,{codeword:G.codeword,mode:mode()});
  V.heard=t; if(!p) return fail("Niet verstaan."); if(p.type==="error") return fail(p.msg); run(p);
}
function run(p){
  if(view!=="play"||!G.match){ paintVoice(); return; }
  if(p.type==="total") submitTotal(p.value); else if(p.type==="darts") submitDarts(p.darts); else if(p.type==="atc") submitAtc(p.darts); else if(p.type==="cmd") doCmd(p.cmd);
}
function fail(msg){ V.status=msg; paintVoice(); speak(msg); return false; }
function wake(){ try{ if(navigator.wakeLock&&navigator.wakeLock.request){ navigator.wakeLock.request("screen").then(function(s){ wl=s; },function(){}); } }catch(e){} }
function unwake(){ try{ if(wl) wl.release(); }catch(e){} wl=null; }

/* ---------- wedstrijd ---------- */
function startMatch(){
  var names=G.sel.slice(); if(!names.length) return;
  G.match={variant:G.variant,start:G.variant==="atc"?0:parseInt(G.variant,10),dbl:!!G.doubleOut,legsToWin:G.legsToWin,skip:!!G.atcSkip,names:names,
    legs:names.map(function(){ return 0; }),legNo:1,starter:0,agg:names.map(function(){ return {points:0,darts:0,hi:0,n180:0,hits:0}; }),leg:null,won:null};
  newLeg(); view="play"; V.status=""; V.heard=""; save(); render(); wake();
  speak("Game on. "+names[0]+" begint.");
}
function newLeg(){ var M=G.match; M.leg={cur:M.starter,rem:M.names.map(function(){ return M.start; }),tgt:M.names.map(function(){ return 1; }),bulls:M.names.map(function(){ return 0; }),hist:[]}; M.won=null; kpReset(); }
function canFinish(rem,dbl){ return rem>=1&&rem<=180&&!!L.checkout(rem,3,dbl); }
function turnCall(){ var M=G.match, lg=M.leg, pi=lg.cur, rem=lg.rem[pi], c; if(M.variant==="atc") return ""; c=rem<=180?L.checkout(rem,3,M.dbl):null; return c?M.names[pi]+", "+rem+" over: "+c.map(L.say).join(", ")+".":""; }
function submitTotal(total){
  var M=G.match, lg, pi, before, after, rec; if(!M) return;
  if(M.variant==="atc") return fail("Zeg bij 1 tot en met 20: raak, dubbel, triple of mis.");
  if(M.won) return fail("De leg is al uit.");
  lg=M.leg; pi=lg.cur; before=lg.rem[pi];
  if(!(total>=0)||total>180||!L.possible(total)) return fail(total+" kan niet met drie pijlen.");
  after=before-total; rec={pi:pi,before:before,total:0,bust:false,finish:false,darts:null,nd:3,ch:canFinish(before,M.dbl)};
  if(after<0||(M.dbl&&after===1)) rec.bust=true;
  else if(after===0){ if(!L.checkout(before,3,M.dbl)) return fail(before+" kan niet in drie pijlen uit."); rec.finish=true; rec.total=total; }
  else rec.total=total;
  pushRec(rec);
}
function submitDarts(darts){
  var M=G.match, lg, pi, before, r, i, d, v, rec; if(!M) return;
  if(M.variant==="atc") return submitAtc(darts);
  if(M.won) return fail("De leg is al uit.");
  lg=M.leg; pi=lg.cur; before=lg.rem[pi]; r=before; rec={pi:pi,before:before,total:0,bust:false,finish:false,darts:[],nd:3,ch:canFinish(before,M.dbl)};
  for(i=0;i<darts.length&&i<3;i++){ d=darts[i]; v=L.val(d); rec.darts.push({m:d.m,n:d.n});
    if(r-v<0||(M.dbl&&r-v===1)||(r-v===0&&M.dbl&&d.m!==2)){ rec.bust=true; break; }
    r-=v; if(r===0){ rec.finish=true; rec.nd=i+1; break; } }
  rec.total=rec.bust?0:before-r;
  pushRec(rec);
}
function pushRec(rec){
  var M=G.match, lg=M.leg, pi=rec.pi, nm=M.names[pi], pre=rec.darts&&rec.darts.length?rec.darts.map(L.say).join(", ")+": ":"", txt, na;
  lg.hist.push(rec); kpReset();
  if(rec.finish){ lg.rem[pi]=0; M.won={pi:pi}; sfx("win"); flash("go","Game shot!",nm+" gooit "+rec.before+" uit",2600);
    txt=pre+"Game shot! "+nm+" wint de "+(M.legs[pi]+1>=M.legsToWin?"wedstrijd":"leg")+"."; }
  else {
    if(rec.bust){ sfx("bust"); flash("bust","Kapot",nm+" blijft op "+rec.before,1800); txt=pre+"Kapot. "+nm+" blijft op "+rec.before+"."; }
    else { lg.rem[pi]=rec.before-rec.total;
      if(rec.total===180){ sfx("big"); flash("hi","180",nm,2200); txt="Honderdtachtig! Nog "+lg.rem[pi]+"."; }
      else { sfx("tick"); txt=pre+rec.total+". Nog "+lg.rem[pi]+"."; } }
    lg.cur=(pi+1)%M.names.length; na=turnCall(); if(na) txt+=" "+na; }
  V.status=""; save(); render(); speak(txt);
}
function simAtc(M,t,b,darts){
  var o={t:t,b:b,finish:false,err:null,res:[],nd:0,hits:0,dbl:0,tpl:0}, i, d, nt, has;
  for(i=0;i<darts.length&&i<3;i++){ d=darts[i]; o.nd=i+1; has=d.n!==null&&d.n!==undefined;
    if(!d.m){ o.res.push("Mis"); continue; }
    if(o.t<=20){
      if(d.n===25){ o.err="Doel is "+o.t+", niet de bull."; return o; }
      if(has&&d.n!==o.t){ o.err="Doel is "+o.t+", niet "+d.n+"."; return o; }
      o.res.push((d.m===3?"T":d.m===2?"D":"")+o.t); o.hits++; if(d.m===2) o.dbl++; if(d.m===3) o.tpl++;
      nt=o.t+d.m; o.t=nt>20?((M.skip||o.t===20)?21:20):nt;
    } else {
      if(has&&d.n!==25){ o.err="Doel is de bull."; return o; }
      if(d.m===3){ o.err="Triple bull bestaat niet."; return o; }
      o.res.push(d.m===2?"Bullseye":"Bull"); o.hits++; o.b+=d.m; if(o.b>=2){ o.b=2; o.finish=true; break; }
    }
  }
  return o;
}
function submitAtc(darts){
  var M=G.match, lg, pi, nm, o, txt; if(!M) return;
  if(M.variant!=="atc") return fail("Dit is geen 1 tot en met 20.");
  if(M.won) return fail("Het potje is al uit.");
  lg=M.leg; pi=lg.cur; nm=M.names[pi]; o=simAtc(M,lg.tgt[pi],lg.bulls[pi],darts);
  if(o.err) return fail(o.err);
  lg.hist.push({pi:pi,bt:lg.tgt[pi],bb:lg.bulls[pi],res:o.res,nd:o.finish?o.nd:3,hits:o.hits,dbl:o.dbl,tpl:o.tpl,finish:o.finish});
  lg.tgt[pi]=o.t; lg.bulls[pi]=o.b; kpReset();
  if(o.finish){ M.won={pi:pi}; sfx("win"); flash("go","Rond!",nm+" is als eerste rond",2600); txt="Game shot! "+nm+" is rond."; }
  else { sfx("tick"); lg.cur=(pi+1)%M.names.length; txt=nm+(o.hits?"":" mist alles en")+" staat op "+(o.t<=20?o.t:"de bull"+(o.b?", nog 1":""))+"."; }
  V.status=""; save(); render(); speak(txt);
}
function undo(){
  var M=G.match, lg, rec; if(!M) return;
  if(kp.darts.length||kp.buf||kp.terms.length||kp.pre>1){ kpReset(); render(); return; }
  lg=M.leg; rec=lg.hist.pop(); if(!rec) return fail("Er is niets om te herstellen.");
  if(M.variant==="atc"){ lg.tgt[rec.pi]=rec.bt; lg.bulls[rec.pi]=rec.bb; } else lg.rem[rec.pi]=rec.before;
  lg.cur=rec.pi; M.won=null; V.status=""; save(); render(); speak("Hersteld. "+M.names[rec.pi]+" gooit opnieuw.");
}
function doCmd(c){
  var M=G.match, lg, pi, atc, parts, rem, co, t; if(!M) return;
  if(c==="undo") return undo();
  if(c==="next"){ if(M.won) return confirmLeg(); return fail("De leg is nog bezig."); }
  lg=M.leg; pi=lg.cur; atc=M.variant==="atc";
  if(c==="score"){ parts=M.names.map(function(nm,i){ return nm+" "+(atc?(lg.tgt[i]<=20?"op "+lg.tgt[i]:"op de bull"):lg.rem[i]); });
    V.status="Stand: "+parts.join(", "); paintVoice(); speak(parts.join(", ")+"."+(M.won?"":" "+M.names[pi]+" is aan de beurt.")); return; }
  if(c==="finish"){
    if(atc) t=M.names[pi]+" moet "+(lg.tgt[pi]<=20?lg.tgt[pi]:"de bull")+".";
    else { rem=lg.rem[pi]; co=rem<=180?L.checkout(rem,3,M.dbl):null; t=co?M.names[pi]+", "+rem+": "+co.map(L.say).join(", ")+".":M.names[pi]+" staat op "+rem+". Daar kun je nog niet op uit."; }
    V.status=t; paintVoice(); speak(t); }
}
function legDarts(lg,pi){ var d=0; lg.hist.forEach(function(r){ if(r.pi===pi) d+=r.nd; }); return d; }
function commitLeg(){
  var M=G.match, lg=M.leg, w=M.won.pi, atc=M.variant==="atc";
  M.names.forEach(function(nm,pi){
    var s=st(nm), a=M.agg[pi], k=0, x, t, d, key;
    if(atc){ t=s.atc; t.legs++; if(pi===w){ t.legWins++; d=legDarts(lg,pi); if(!t.best||d<t.best) t.best=d; }
      lg.hist.forEach(function(r){ if(r.pi!==pi) return; t.darts+=r.nd; t.hits+=r.hits; t.dbl+=r.dbl; t.tpl+=r.tpl; a.darts+=r.nd; a.hits+=r.hits; }); return; }
    x=s.x01; x.legs++;
    lg.hist.forEach(function(r){ if(r.pi!==pi) return;
      x.darts+=r.nd; x.points+=r.total; if(k<3){ x.f9p+=r.total; x.f9d+=r.nd; } k++;
      if(r.bust) x.busts++; if(r.ch) x.finCh++; if(r.total>x.hi) x.hi=r.total;
      if(r.total===180) x.n180++; else if(r.total>=140) x.n140++; else if(r.total>=100) x.n100++; else if(r.total>=60) x.n60++;
      if(r.finish&&r.before>x.hiOut) x.hiOut=r.before;
      a.points+=r.total; a.darts+=r.nd; if(r.total>a.hi) a.hi=r.total; if(r.total===180) a.n180++; });
    if(pi===w){ x.legWins++; d=legDarts(lg,pi); key="best"+M.start; if(key in x&&(!x[key]||d<x[key])) x[key]=d; }
  });
}
function confirmLeg(){
  var M=G.match, w; if(!M||!M.won) return; w=M.won.pi;
  commitLeg(); M.legs[w]++;
  if(M.legs[w]>=M.legsToWin) return endMatch(w);
  M.legNo++; M.starter=(M.starter+1)%M.names.length; newLeg(); save(); render();
  speak("Leg "+M.legNo+". "+M.names[M.leg.cur]+" begint.");
}
function endMatch(w){
  var M=G.match, atc=M.variant==="atc", wn=M.names[w], multi=M.names.length>1, s2;
  M.names.forEach(function(nm,pi){ var s=st(nm), k;
    if(multi){ if(atc){ s.atc.games++; if(pi===w) s.atc.wins++; } else { s.x01.matches++; if(pi===w) s.x01.wins++; } }
    if(pi!==w){ k=pairKey(wn,nm); G.h2h[k]=G.h2h[k]||{}; G.h2h[k][wn]=(G.h2h[k][wn]||0)+1; G.h2h[k][nm]=G.h2h[k][nm]||0; } });
  G.last={variant:M.variant,start:M.start,names:M.names.slice(),legs:M.legs.slice(),w:w,agg:M.agg,at:Date.now()};
  G.history.unshift({v:atc?"1 t/m 20":String(M.start),names:M.names.slice(),legs:M.legs.slice(),w:wn,at:G.last.at}); if(G.history.length>40) G.history.length=40;
  G.match=null; view="done"; save(); render(); unwake();
  if(M.names.length===2){ s2=h2h(M.names[0],M.names[1]); speak(wn+" wint de wedstrijd. Onderling: "+M.names[0]+" "+s2[0]+", "+M.names[1]+" "+s2[1]+"."); }
  else speak(wn+(multi?" wint de wedstrijd.":" is klaar."));
}

/* ---------- schermen ---------- */
function render(){
  if(view==="stats") return renderStats();
  if(G.match){ view="play"; return renderPlay(); }
  if(view==="done"&&G.last) return renderDone();
  view="setup"; renderSetup();
}
function renderSetup(){
  var atc=G.variant==="atc", a, b, s, h='<div class="screen"><div class="head"><h1>Darts</h1><button class="tbtn" data-act="rules">Regels</button></div>';
  h+='<div class="seg big">'+["301","501","atc"].map(function(v){ return '<button data-var="'+v+'" aria-pressed="'+(G.variant===v)+'">'+(v==="atc"?"1-20":v)+'</button>'; }).join("")+'</div>';
  if(!atc) h+='<div class="seg"><button data-out="1" aria-pressed="'+!!G.doubleOut+'">Dubbel uit</button><button data-out="0" aria-pressed="'+!G.doubleOut+'">Vrij uit</button></div>';
  else h+='<div class="seg"><button data-skip="1" aria-pressed="'+!!G.atcSkip+'">Springen mag</button><button data-skip="0" aria-pressed="'+!G.atcSkip+'">20 moet raak</button></div><p class="note">Enkel 1 verder, dubbel 2, triple 3, daarna twee keer bull of één bullseye. Springen mag: triple 19 gaat door naar de bull.</p>';
  h+='<div class="seg lbl"><span class="seglbl">Eerste tot</span>'+[1,2,3,5].map(function(n){ return '<button data-legs="'+n+'" aria-pressed="'+(G.legsToWin===n)+'">'+n+'</button>'; }).join("")+'<span class="seglbl">'+(G.legsToWin===1?"leg":"legs")+'</span></div>';
  h+='<h2>Wie gooit er mee</h2><div class="chips">'+G.roster.map(function(nm){ var i=G.sel.indexOf(nm); return '<button class="chip'+(i>=0?' on':'')+'" data-pl="'+esc(nm)+'">'+(i>=0?'<i>'+(i+1)+'</i>':'')+esc(nm)+'</button>'; }).join("")+'</div>';
  h+='<div class="row"><input class="txt" id="dnew" type="text" maxlength="16" placeholder="Nieuwe speler" autocomplete="off" aria-label="Nieuwe speler"><button class="tbtn" id="dadd">Toevoegen</button></div>';
  h+='<p class="note">Tik de spelers aan in de volgorde waarin ze gooien.</p>';
  if(G.sel.length===2){ a=G.sel[0]; b=G.sel[1]; s=h2h(a,b);
    h+='<p class="h2h">Onderling <b>'+esc(a)+' '+s[0]+'</b> tegen <b>'+s[1]+' '+esc(b)+'</b> <button class="link" id="dedit">bewerken</button></p>';
    if(editH2h) h+='<div class="row"><input class="txt n" id="dh2ha" type="number" min="0" inputmode="numeric" value="'+s[0]+'" aria-label="'+esc(a)+'"><input class="txt n" id="dh2hb" type="number" min="0" inputmode="numeric" value="'+s[1]+'" aria-label="'+esc(b)+'"><button class="tbtn go" id="dh2hok">Opslaan</button></div>'; }
  h+='<button class="start" id="dstart"'+(G.sel.length?'':' disabled')+'>Game on</button>';
  h+='<div class="row"><label for="dcode">Codewoord voor spraak</label><input class="txt" id="dcode" type="text" maxlength="14" value="'+esc(G.codeword)+'" autocomplete="off"></div>';
  h+='<div class="btns"><button class="tbtn" data-act="stats">Statistieken</button></div></div>';
  root.innerHTML=h;
}
function liveAgg(pi){ var M=G.match, a=M.agg[pi], p=a.points, d=a.darts, last=null; M.leg.hist.forEach(function(r){ if(r.pi===pi){ p+=r.total||0; d+=r.nd; last=r; } }); return {avg:d?p/d*3:null,last:last}; }
function preview(darts){
  var M=G.match, lg=M.leg, r=lg.rem[lg.cur], o={rem:r,left:3,bust:false,finish:false}, i, d, v;
  for(i=0;i<darts.length;i++){ d=darts[i]; v=L.val(d); if(r-v<0||(M.dbl&&r-v===1)||(r-v===0&&M.dbl&&d.m!==2)){ o.bust=true; break; } r-=v; if(r===0){ o.finish=true; break; } }
  o.rem=r; o.left=3-darts.length; return o;
}

/* ---------- rekenmachine: totaal of losse pijlen op hetzelfde toetsenbord ---------- */
function isDartVal(v){ return (v>=0&&v<=20)||v===25||v===50; }
function plainDart(v){ return v===0?{m:0,n:0}:v===50?{m:2,n:25}:{m:1,n:v}; }
function termLabel(t){ return t.free!==undefined?String(t.free):L.label(t); }
function termVal(t){ return t.free!==undefined?t.free:L.val(t); }
function allDarts(a){ for(var i=0;i<a.length;i++) if(a[i].free!==undefined) return false; return true; }
function calcBusy(){ return kp.terms.length>0||kp.pre>1||kp.buf!==""; }
function entryDarts(){ /* de pijlen die al zeker zijn, voor de live stand en de finish */
  var M=G.match; if(!M||M.variant==="atc") return []; if(G.input==="darts") return kp.darts; return allDarts(kp.terms)?kp.terms:[];
}
function pendingTerm(){
  var v; if(kp.buf==="") return null; v=parseInt(kp.buf,10);
  if(kp.pre>1) return ((v>=1&&v<=20)||(v===25&&kp.pre===2))?{m:kp.pre,n:v}:null;
  return isDartVal(v)?plainDart(v):{free:v};
}
function calcDisp(){
  var M=G.match, lg=M.leg, rem=lg.rem[lg.cur], parts, pend, pt, all, sum, pv, after, st;
  function word(a){ return (a<0||(M.dbl&&a===1))?"kapot":a===0?"uit":"nog "+a; }
  if(!kp.terms.length&&kp.pre===1){
    if(kp.buf==="") return {expr:"0",right:esc(M.names[lg.cur])+" gooit",empty:true};
    return {expr:kp.buf,right:word(rem-parseInt(kp.buf,10))};
  }
  parts=kp.terms.map(termLabel); pend=(kp.pre===3?"T":kp.pre===2?"D":"")+kp.buf; parts.push(pend!==""?pend:"…");
  pt=pendingTerm(); all=kp.terms.concat(pt?[pt]:[]); sum=all.reduce(function(a,t){ return a+termVal(t); },0);
  if(allDarts(all)){ pv=preview(all); st=pv.bust?"kapot":pv.finish?"uit":"nog "+pv.rem; } else st=word(rem-sum);
  return {expr:parts.join(" + "),right:"= "+sum+", "+st};
}
function calcCommit(mod){
  var v, t; if(kp.buf===""||kp.terms.length>=3) return false; v=parseInt(kp.buf,10);
  if(mod>1){ if(!((v>=1&&v<=20)||(v===25&&mod===2))){ fail((mod===3?"Triple":"Dubbel")+" kan alleen op 1 tot en met 20"+(mod===2?" en op de bull, 25.":".")); return false; } t={m:mod,n:v}; }
  else t=isDartVal(v)?plainDart(v):{free:v};
  kp.terms.push(t); kp.buf=""; kp.pre=1; V.status=""; return true;
}
function calcAfter(){ /* na elke pijl: kapot, uit of drie pijlen boekt vanzelf; true als er geboekt of afgehandeld is */
  var pv;
  if(allDarts(kp.terms)){ pv=preview(kp.terms); if(pv.bust||pv.finish||kp.terms.length===3){ submitDarts(kp.terms.slice()); return true; } return false; }
  if(kp.terms.length===3){ submitTotal(kp.terms.reduce(function(a,t){ return a+termVal(t); },0)); if(G.match&&kp.terms.length) render(); return true; }
  return false;
}
function calcDigit(d){
  var nb, v, ok;
  if(kp.terms.length>=3) return;
  if(kp.pre>1){ /* Dubbel of Triple staat klaar: het getal is een vak, 1 tot en met 20 */
    nb=kp.buf+d; v=parseInt(nb,10); ok=(v>=1&&v<=20)||(v===25&&kp.pre===2);
    if(ok){ kp.buf=String(v); if(kp.buf!=="1"&&kp.buf!=="2"){ calcCommit(kp.pre); if(!calcAfter()) render(); return; } return render(); }
    if(kp.buf===""){ return render(); }
    if(!calcCommit(kp.pre)) return render();
    if(calcAfter()) return;
    kp.buf=d==="0"?"0":d; return render();
  }
  nb=(kp.buf+d).replace(/^0+(?=\d)/,""); if(nb.length<=3&&parseInt(nb,10)<=180) kp.buf=nb; render();
}
function calcMod(m){
  if(kp.terms.length>=3) return;
  if(kp.buf!==""&&kp.pre===1){ if(!calcCommit(m)) return render(); if(!calcAfter()) render(); return; }
  if(kp.buf!==""){ if(!calcCommit(kp.pre)) return render(); if(calcAfter()) return; kp.pre=m; return render(); }
  kp.pre=kp.pre===m?1:m; render();
}
function calcPlus(){
  if(kp.buf===""){ kp.pre=1; return render(); }
  if(!calcCommit(kp.pre)) return render();
  if(!calcAfter()) render();
}
function calcMiss(){
  if(kp.buf!==""){ if(!calcCommit(kp.pre)) return render(); if(calcAfter()) return; }
  if(kp.terms.length>=3) return; kp.pre=1; kp.terms.push({m:0,n:0}); if(!calcAfter()) render();
}
function calcBack(){ if(kp.buf!=="") kp.buf=kp.buf.slice(0,-1); else if(kp.pre>1) kp.pre=1; else kp.terms.pop(); render(); }
function calcOk(){
  if(kp.buf!==""){
    if(!kp.terms.length&&kp.pre===1) return submitTotal(parseInt(kp.buf,10));
    if(!calcCommit(kp.pre)) return render();
  } else kp.pre=1;
  if(!kp.terms.length) return submitTotal(0);
  if(allDarts(kp.terms)) return submitDarts(kp.terms.slice());
  submitTotal(kp.terms.reduce(function(a,t){ return a+termVal(t); },0)); if(G.match&&kp.terms.length) render();
}
function finBand(){
  var M=G.match, lg=M.leg, pi=lg.cur, atc=M.variant==="atc", last=lg.hist[lg.hist.length-1], pv, rem, left, co, t;
  if(M.won) return '<section class="fin go"><div class="tok fit"><span>'+(atc?"Rond!":"Game shot!")+'</span></div></section>';
  if(atc) return '<section class="fin"><div class="info fit">'+(last?esc(M.names[last.pi])+": "+esc(last.res.join(", ")):"Enkel 1 verder, dubbel 2, triple 3")+'</div></section>';
  pv=entryDarts().length?preview(entryDarts()):null; rem=pv?pv.rem:lg.rem[pi]; left=pv?pv.left:3; co=(rem<=180&&left>0)?L.checkout(rem,left,M.dbl):null;
  if(co) return '<section class="fin go"><div class="tok fit">'+co.map(function(d){ return '<span>'+L.label(d)+'</span>'; }).join("")+'</div></section>';
  if(M.dbl&&rem<=170&&left===3) t="Geen finish op "+rem;
  else t=last?esc(M.names[last.pi])+(last.bust?" gooide zich kapot":" gooide "+last.total):"Game on";
  return '<section class="fin"><div class="info fit">'+t+'</div></section>';
}
function padHtml(){
  var M=G.match, lg=M.leg, pi=lg.cur, atc=M.variant==="atc", h='<section class="pad">', o, t, n, dsp, busy;
  if(atc){
    o=simAtc(M,lg.tgt[pi],lg.bulls[pi],kp.darts); t=o.t;
    h+='<div class="slots">'+[0,1,2].map(function(i){ return '<span'+(o.res[i]?'':' class="e"')+'>'+(o.res[i]||(i+1))+'</span>'; }).join("")+'</div>';
    if(t<=20) h+='<div class="agrid"><button class="key alt" data-atc="0">Mis</button><button class="key" data-atc="1">Raak</button><button class="key" data-atc="2">Dubbel</button><button class="key" data-atc="3">Triple</button></div>';
    else h+='<div class="agrid three"><button class="key alt" data-atc="0">Mis</button><button class="key" data-atc="b1">Bull</button><button class="key" data-atc="b2">Bullseye</button></div>';
    h+='<div class="arow"><button class="key alt" data-act="back" aria-label="Wis">⌫</button><button class="key ok" data-act="ok">OK</button></div>';
  } else if(G.input==="darts"){
    h+='<div class="slots">'+[0,1,2].map(function(i){ var d=kp.darts[i]; return '<span'+(d?'':' class="e"')+'>'+(d?L.label(d):(i+1))+'</span>'; }).join("")+'</div>';
    h+='<div class="mods">'+[[1,"Enkel"],[2,"Dubbel"],[3,"Triple"]].map(function(x){ return '<button class="key" data-mod="'+x[0]+'" aria-pressed="'+(kp.mod===x[0])+'">'+x[1]+'</button>'; }).join("")+'</div>';
    h+='<div class="ngrid">'; for(n=1;n<=20;n++) h+='<button class="key" data-num="'+n+'">'+n+'</button>'; h+='</div>';
    h+='<div class="nrow"><button class="key alt" data-bull="0">Mis</button><button class="key" data-bull="25">Bull</button><button class="key sm" data-bull="50">Bullseye</button><button class="key alt" data-act="back" aria-label="Wis">⌫</button><button class="key ok" data-act="ok">OK</button></div>';
  } else {
    dsp=calcDisp(); busy=calcBusy();
    h+='<div class="kdisp"><div class="kex"><b class="fit'+(dsp.empty?' e':'')+'">'+esc(dsp.expr)+'</b></div><span>'+dsp.right+'</span></div>';
    h+='<div class="kfun"><button class="key" data-cmod="2" aria-pressed="'+(kp.pre===2)+'">Dubbel</button><button class="key" data-cmod="3" aria-pressed="'+(kp.pre===3)+'">Triple</button><button class="key plus" data-act="plus" aria-label="Plus, volgende pijl">+</button></div>';
    h+='<div class="kgrid">'+[1,2,3,4,5,6,7,8,9].map(function(x){ return '<button class="key" data-dig="'+x+'">'+x+'</button>'; }).join("")+'<button class="key alt" data-act="back" aria-label="Wis">⌫</button><button class="key" data-dig="0">0</button><button class="key ok" data-act="ok">OK</button></div>';
    h+='<div class="kquick"><button class="key alt" data-q="0">'+(busy?"Mis":"Niks")+'</button>'+[26,60,100].map(function(x){ return '<button class="key alt" data-q="'+x+'"'+(busy?' disabled':'')+'>'+x+'</button>'; }).join("")+'<button class="key ok" data-act="uit"'+(!busy&&L.checkout(lg.rem[pi],3,M.dbl)?'':' disabled')+'>Uit</button></div>';
  }
  return h+'</section>';
}
function wonPad(){
  var M=G.match, lg=M.leg, w=M.won.pi, nm=M.names[w], atc=M.variant==="atc", rec=lg.hist[lg.hist.length-1], d=legDarts(lg,w), last=M.legs[w]+1>=M.legsToWin, mn,
    h='<section class="pad won"><p class="wtxt"><b>'+esc(nm)+'</b> '+(atc?"is rond":"gooit "+rec.before+" uit")+' in '+d+' pijlen</p>';
  if(!atc&&!rec.darts){ mn=L.minDarts(rec.before,M.dbl)||3; if(mn<3) h+='<div class="seg"><span class="seglbl">Laatste beurt</span>'+[1,2,3].filter(function(k){ return k>=mn; }).map(function(k){ return '<button data-nd="'+k+'" aria-pressed="'+(rec.nd===k)+'">'+k+(k===1?" pijl":" pijlen")+'</button>'; }).join("")+'</div>'; }
  return h+'<div class="wbtn"><button class="key ok" data-act="next">'+(last?"Wedstrijd afsluiten":"Volgende leg")+'</button><button class="key alt" data-act="undo">Herstel</button></div></section>';
}
function renderPlay(){
  var M=G.match, lg=M.leg, atc=M.variant==="atc", n=M.names.length, pi=lg.cur, keys=!!G.keys&&!M.won, pv=(!atc&&entryDarts().length)?preview(entryDarts()):null, h;
  h='<div class="play'+(keys?' keys':'')+(M.won?' over':'')+'">';
  h+='<header class="top"><span>'+(atc?"1 t/m 20":M.start+(M.dbl?", dubbel uit":", vrij uit"))+'</span><span class="sp"></span>'+(M.legsToWin>1?'<span>Leg '+M.legNo+', eerste tot '+M.legsToWin+'</span>':'')+'<button class="tbtn" data-act="menu">Menu</button></header>';
  h+='<section class="bands n'+(n>4?"x":n)+'">';
  M.names.forEach(function(nm,i){
    var la=liveAgg(i), cur=i===pi&&!M.won, meta=[], long=false, big, t, b, o;
    if(atc){ t=lg.tgt[i]; b=lg.bulls[i]; if(cur&&kp.darts.length){ o=simAtc(M,t,b,kp.darts); t=o.t; b=o.b; }
      big=t<=20?String(t):"Bull"; long=t>20; meta.push(t<=20?"gooit op":(b?"nog 1 bull":"2x bull of bullseye")); }
    else { big=String(cur&&pv?pv.rem:lg.rem[i]); if(la.avg!==null) meta.push("gem. "+num(la.avg)); if(la.last) meta.push(la.last.bust?"kapot":"laatste "+la.last.total); }
    if(n===2) meta.push("onderling "+h2h(nm,M.names[1-i])[0]);
    h+='<div class="band'+(cur?' cur':'')+(M.won&&M.won.pi===i?' won':'')+'"><div class="who">'+ARROW+'<span class="nm">'+esc(nm)+'</span>'+(M.legsToWin>1?'<span class="legs">'+M.legs[i]+'</span>':'')+'</div><div class="digits"><span class="fit '+(long?'long':big.length<=1?'c1':big.length===2?'c2':'c3')+'">'+big+'</span></div><div class="meta">'+meta.map(function(x){ return '<span>'+esc(x)+'</span>'; }).join("")+'</div></div>';
  });
  h+='</section>'+finBand()+'<section class="say" id="say"></section>';
  if(M.won) h+=wonPad(); else if(keys) h+=padHtml();
  h+='<footer class="bar"><button class="mic" id="mic" data-act="mic">Mic</button><button data-act="keys" aria-pressed="'+!!G.keys+'">Toetsen</button><button data-act="undo">Herstel</button></footer></div>';
  root.innerHTML=h; paintVoice(); fitAll();
}
function paintVoice(){
  var s=$("say"), m=$("mic"), b=backend(), l1, l2;
  if(!s||!m||view!=="play") return;
  if(!b){ l1=V.pending?"Spraak laden":"Spraak werkt hier niet"; l2=V.pending?"":(FRAMED?"Binnen Claude kan deze pagina niet bij de microfoon, los van jouw toestemming. Als webpagina in Chrome wel.":"Deze browser heeft geen spraakherkenning. Gebruik Chrome."); }
  else if(V.on){ l1=V.speaking?"Ik praat even":(V.active?"Luistert":"Microfoon start"); l2=V.partial||V.status||(V.heard?"Gehoord: "+V.heard:"Zeg: "+G.codeword+(mode()==="atc"?" raak, mis, dubbel":" 52. Of: score, finish")); }
  else { l1="Microfoon uit"; l2=V.status||(V.heard?"Laatste: "+V.heard:"Tik op Mic"+(G.listen==="tap"?" of op het bord":"")+" en zeg: "+G.codeword+(mode()==="atc"?" raak, mis, dubbel":" 52")); }
  s.className="say"+(!V.on&&V.status?" long":"")+(V.on||V.status?"":" off");
  s.innerHTML=V.on?'<b>'+esc(l1)+'</b><small>'+esc(l2)+'</small>':'<small>'+esc(V.status||"")+'</small>';
  m.className="mic"+(V.on?" on":""); m.disabled=!b; m.setAttribute("aria-pressed",String(V.on)); m.textContent=V.on?"Luistert":"Mic";
  m.style.display=(b||V.pending)?"":"none"; if(m.parentNode) m.parentNode.className="bar"+((b||V.pending)?"":" nomic");
}
function fitAll(){ /* laat grote cijfers en finishes nooit buiten hun vak lopen */
  var els=root.querySelectorAll(".fit"), i, e, p, fs, k;
  for(i=0;i<els.length;i++){ e=els[i]; p=e.parentNode; e.style.fontSize=""; if(!p||!p.clientWidth) continue;
    fs=parseFloat(window.getComputedStyle(e).fontSize)||0; k=0;
    while(fs>8&&e.scrollWidth>p.clientWidth-10&&k<16){ fs*=0.92; e.style.fontSize=fs+"px"; k++; } }
}
function row(lbl,vals){ return '<tr><td>'+lbl+'</td>'+vals.map(function(v){ return '<td>'+v+'</td>'; }).join("")+'</tr>'; }
function renderDone(){
  var R=G.last, atc=R.variant==="atc", wn=R.names[R.w], s, h='<div class="screen"><div class="verdict"><b>'+esc(wn)+(R.names.length>1?" wint":" is klaar")+'</b><span>'+(R.names.length>1?esc(R.names.map(function(n,i){ return n+" "+R.legs[i]; }).join(", "))+" in legs":"Solo gegooid")+'</span></div>';
  h+='<div class="tscroll"><table><tr><th>'+(atc?"1 t/m 20":R.start)+'</th>'+R.names.map(function(n){ return '<th>'+esc(n)+'</th>'; }).join("")+'</tr>';
  if(atc) h+=row("Pijlen",R.agg.map(function(a){ return a.darts; }))+row("Raak",R.agg.map(function(a){ return a.darts?Math.round(a.hits/a.darts*100)+"%":"–"; }));
  else h+=row("Gemiddelde",R.agg.map(function(a){ return a.darts?num(a.points/a.darts*3):"–"; }))+row("Hoogste beurt",R.agg.map(function(a){ return a.hi; }))+row("180’s",R.agg.map(function(a){ return a.n180; }))+row("Pijlen",R.agg.map(function(a){ return a.darts; }));
  h+='</table></div>';
  if(R.names.length===2){ s=h2h(R.names[0],R.names[1]); h+='<p class="h2h">Onderling <b>'+esc(R.names[0])+' '+s[0]+'</b> tegen <b>'+s[1]+' '+esc(R.names[1])+'</b></p>'; }
  h+='<div class="btns"><button class="tbtn go" data-act="again">Revanche</button><button class="tbtn" data-act="setup">Ander spel</button><button class="tbtn" data-act="stats">Statistieken</button></div></div>';
  root.innerHTML=h;
}
function renderStats(){
  var names=G.roster.filter(function(n){ return G.stats[n]; }), h='<div class="screen"><div class="head"><h1>Cijfers</h1><button class="tbtn" data-act="back2">Terug</button></div>', X, T, pairs, head;
  if(!names.length) h+='<p class="note">Nog niets gegooid. De cijfers vullen zich vanzelf.</p>';
  else {
    head='<tr><th></th>'+names.map(function(n){ return '<th>'+esc(n)+'</th>'; }).join("")+'</tr>';
    X=names.map(function(n){ return G.stats[n].x01; }); T=names.map(function(n){ return G.stats[n].atc; });
    if(X.some(function(x){ return x.legs; })){
      h+='<h2>301 en 501</h2><div class="tscroll"><table>'+head+
        row("Wedstrijden",X.map(function(x){ return x.matches; }))+row("Gewonnen",X.map(function(x){ return x.wins; }))+
        row("Legs gewonnen",X.map(function(x){ return x.legWins+" van "+x.legs; }))+
        row("Gemiddelde",X.map(function(x){ return x.darts?num(x.points/x.darts*3):"–"; }))+
        row("Eerste 9 pijlen",X.map(function(x){ return x.f9d?num(x.f9p/x.f9d*3):"–"; }))+
        row("Hoogste beurt",X.map(function(x){ return x.hi||"–"; }))+
        row("180’s",X.map(function(x){ return x.n180; }))+row("140 of meer",X.map(function(x){ return x.n140; }))+row("100 of meer",X.map(function(x){ return x.n100; }))+row("60 of meer",X.map(function(x){ return x.n60; }))+
        row("Hoogste finish",X.map(function(x){ return x.hiOut||"–"; }))+
        row("Beste leg 501",X.map(function(x){ return x.best501?x.best501+" pijlen":"–"; }))+row("Beste leg 301",X.map(function(x){ return x.best301?x.best301+" pijlen":"–"; }))+
        row("Finishbeurten benut",X.map(function(x){ return x.finCh?Math.round(x.legWins/x.finCh*100)+"% ("+x.legWins+" van "+x.finCh+")":"–"; }))+
        row("Kapot gegooid",X.map(function(x){ return x.busts; }))+'</table></div>'; }
    if(T.some(function(t){ return t.legs; })){
      h+='<h2>1 t/m 20</h2><div class="tscroll"><table>'+head+
        row("Wedstrijden",T.map(function(t){ return t.games; }))+row("Gewonnen",T.map(function(t){ return t.wins; }))+
        row("Potjes rond",T.map(function(t){ return t.legWins+" van "+t.legs; }))+
        row("Snelste rondje",T.map(function(t){ return t.best?t.best+" pijlen":"–"; }))+
        row("Raak",T.map(function(t){ return t.darts?Math.round(t.hits/t.darts*100)+"%":"–"; }))+
        row("Dubbels",T.map(function(t){ return t.dbl; }))+row("Triples",T.map(function(t){ return t.tpl; }))+'</table></div>'; }
  }
  pairs=Object.keys(G.h2h);
  if(pairs.length) h+='<h2>Onderling</h2><div class="list">'+pairs.map(function(k){ var p=k.split("|"), o=G.h2h[k]; return '<div><b>'+esc(p[0])+' '+(o[p[0]]||0)+'</b> tegen <b>'+(o[p[1]]||0)+' '+esc(p[1])+'</b></div>'; }).join("")+'</div>';
  if(G.history.length) h+='<h2>Laatste wedstrijden</h2><div class="list">'+G.history.slice(0,10).map(function(m){ var d=new Date(m.at); return '<div>'+d.getDate()+'-'+(d.getMonth()+1)+' '+esc(m.v)+': '+esc(m.names.map(function(n,i){ return n+" "+m.legs[i]; }).join(", "))+(m.names.length>1?'. <b>'+esc(m.w)+'</b> wint.':'')+'</div>'; }).join("")+'</div>';
  h+='<h2>Spelers</h2><div class="chips">'+G.roster.map(function(n){ return '<button class="chip" data-rm="'+esc(n)+'">'+esc(n)+' ✕</button>'; }).join("")+'</div><p class="note">Tik op een naam om die speler met al zijn cijfers te verwijderen.</p>';
  h+='<div class="btns"><button class="tbtn'+(confirmReset===true?' warn':'')+'" data-act="resetstats">'+(confirmReset===true?"Zeker? Alles wordt gewist":"Alle cijfers wissen")+'</button></div></div>';
  root.innerHTML=h;
}

/* ---------- lade: menu en regels ---------- */
function openSheet(html){ $("sheetPanel").innerHTML=html; $("sheet").className="sheet open"; }
function closeSheet(){ $("sheet").className="sheet"; $("sheetPanel").innerHTML=""; confirmStop=false; }
function menuSheet(){
  var M=G.match, atc=M&&M.variant==="atc", fs=!!document.fullscreenElement, h='<h2>Menu</h2>';
  if(M&&!atc) h+='<button class="mrow" data-act="mode">Invoer<span>'+(G.input==="darts"?"bordvakken":"rekenmachine")+'</span></button>';
  if(backend()) h+='<button class="mrow" data-act="listen">Luisteren<span>'+(G.listen==="tap"?"per tik":"doorlopend")+'</span></button>';
  else h+='<div class="mrow">Spraak<span>'+(V.pending?"laden":"werkt hier niet")+'</span></div>';
  h+='<button class="mrow" data-act="spk">Stem praat terug<span>'+(G.speak?"aan":"uit")+'</span></button>';
  h+='<button class="mrow" data-act="snd">Geluidjes<span>'+(G.sound?"aan":"uit")+'</span></button>';
  if(document.documentElement.requestFullscreen) h+='<button class="mrow" data-act="full">Volledig scherm<span>'+(fs?"aan":"uit")+'</span></button>';
  h+='<button class="mrow" data-act="rules">Regels en spraak</button>';
  h+='<button class="mrow" data-act="stats">Statistieken</button>';
  if(M) h+='<div class="row"><input class="txt" id="dcmd" type="text" placeholder="Typ: '+esc(G.codeword)+(atc?' raak, mis, dubbel':' triple 5, 16, tops')+'" autocomplete="off" aria-label="Commando typen"><button class="tbtn" data-act="cmdgo">OK</button></div>';
  if(M) h+='<button class="mrow warn" data-act="stop">'+(confirmStop?"Zeker? Tik nogmaals om te stoppen":"Stoppen met deze wedstrijd")+'</button>';
  h+='<button class="mrow" data-act="close">Sluiten</button>';
  openSheet(h);
}
function rulesSheet(){
  openSheet('<h2>Regels</h2>'+RULES.map(function(r){ return '<h3>'+esc(r[0])+'</h3><ul>'+r[1].map(function(x){ return '<li>'+esc(x)+'</li>'; }).join("")+'</ul>'; }).join("")+'<div class="btns"><button class="tbtn" data-act="close">Sluiten</button></div>');
}

/* ---------- bediening ---------- */
function addPlayer(){ var inp=$("dnew"), nm=inp?inp.value.replace(/\|/g,"").trim():"", ex; if(!nm) return; ex=G.roster.filter(function(x){ return x.toLowerCase()===nm.toLowerCase(); })[0]; if(!ex){ G.roster.push(nm); ex=nm; } if(G.sel.indexOf(ex)<0) G.sel.push(ex); save(); render(); }
function addDart(d){ var pv; if(kp.darts.length>=3) return; kp.darts.push(d); kp.mod=1; pv=preview(kp.darts); if(pv.bust||pv.finish||kp.darts.length===3) return submitDarts(kp.darts.slice()); render(); }
function addAtc(d){ var M=G.match, lg=M.leg, pi=lg.cur, o; if(kp.darts.length>=3) return; kp.darts.push(d); o=simAtc(M,lg.tgt[pi],lg.bulls[pi],kp.darts); if(o.err){ kp.darts.pop(); return fail(o.err); } if(o.finish||kp.darts.length===3) return submitAtc(kp.darts.slice()); render(); }
function onClick(e){
  var t=e.target, b=t&&t.closest?t.closest("button"):null, d, M, act, i, lg, atc, rec, nb, a, bb, k, rm, v;
  if(t&&t.id==="sheet"){ closeSheet(); return; }
  if(!b&&t&&t.closest&&t.closest(".bands")&&G.match&&!G.match.won&&G.listen==="tap"&&backend()&&!V.on){ micOn(); return; } /* per tik: het bord zelf is de knop */
  if(!b||b.disabled) return; d=b.dataset; M=G.match; act=d.act;
  if(b.classList&&b.classList.contains("key")){ try{ if(window.navigator.vibrate) window.navigator.vibrate(8); }catch(e0){} }
  if(act!=="stop") confirmStop=false;
  if(act!=="resetstats"&&d.rm===undefined) confirmReset=false;
  if(act==="close") return closeSheet();
  if(act==="menu") return menuSheet();
  if(act==="rules") return rulesSheet();
  if(d["var"]){ G.variant=d["var"]; save(); return render(); }
  if(d.out!==undefined){ G.doubleOut=d.out==="1"; save(); return render(); }
  if(d.skip!==undefined){ G.atcSkip=d.skip==="1"; save(); return render(); }
  if(d.legs){ G.legsToWin=parseInt(d.legs,10); save(); return render(); }
  if(d.pl!==undefined){ i=G.sel.indexOf(d.pl); if(i>=0) G.sel.splice(i,1); else G.sel.push(d.pl); editH2h=false; save(); return render(); }
  if(b.id==="dadd") return addPlayer();
  if(b.id==="dedit"){ editH2h=!editH2h; return render(); }
  if(b.id==="dh2hok"){ a=G.sel[0]; bb=G.sel[1]; k=pairKey(a,bb); G.h2h[k]=G.h2h[k]||{}; G.h2h[k][a]=Math.max(0,parseInt($("dh2ha").value,10)||0); G.h2h[k][bb]=Math.max(0,parseInt($("dh2hb").value,10)||0); editH2h=false; save(); return render(); }
  if(b.id==="dstart") return startMatch();
  if(act==="stats"){ closeSheet(); prevView=view; view="stats"; return render(); }
  if(act==="back2"){ view=prevView==="stats"?"setup":prevView; return render(); }
  if(act==="setup"){ view="setup"; return render(); }
  if(act==="again"){ if(G.last) G.sel=G.last.names.slice(1).concat(G.last.names.slice(0,1)); return startMatch(); }
  if(d.rm!==undefined){ rm=d.rm; if(confirmReset!==rm){ confirmReset=rm; b.textContent="Zeker? "+rm+" weg"; return; } confirmReset=false; G.roster=G.roster.filter(function(n){ return n!==rm; }); G.sel=G.sel.filter(function(n){ return n!==rm; }); delete G.stats[rm]; Object.keys(G.h2h).forEach(function(key){ if(key.split("|").indexOf(rm)>=0) delete G.h2h[key]; }); save(); return render(); }
  if(act==="resetstats"){ if(confirmReset!==true){ confirmReset=true; return render(); } confirmReset=false; G.stats={}; G.h2h={}; G.history=[]; save(); return render(); }
  if(act==="spk"){ G.speak=!G.speak; if(!G.speak&&window.speechSynthesis){ try{ window.speechSynthesis.cancel(); }catch(e2){} } save(); return menuSheet(); }
  if(act==="snd"){ G.sound=!G.sound; save(); return menuSheet(); }
  if(act==="listen"){ if(V.on) micOff(); G.listen=G.listen==="tap"?"cont":"tap"; save(); return menuSheet(); }
  if(act==="full"){ try{ if(document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().then(null,function(){}); }catch(e3){} return closeSheet(); }
  if(!M) return;
  lg=M.leg; atc=M.variant==="atc";
  if(act==="mic"){ if(V.on) micOff(); else micOn(); return; }
  if(act==="keys"){ G.keys=!G.keys; save(); return render(); }
  if(act==="undo") return undo();
  if(act==="next") return confirmLeg();
  if(act==="mode"){ G.input=G.input==="darts"?"calc":"darts"; kpReset(); save(); render(); return menuSheet(); }
  if(act==="cmdgo"){ v=$("dcmd")?$("dcmd").value:""; closeSheet(); return runText(v); }
  if(act==="stop"){ if(!confirmStop){ confirmStop=true; return menuSheet(); } confirmStop=false; G.match=null; view="setup"; micOff(); unwake(); closeSheet(); save(); return render(); }
  if(d.nd){ rec=lg.hist[lg.hist.length-1]; if(rec&&rec.finish){ rec.nd=parseInt(d.nd,10); save(); } return render(); }
  if(M.won) return;
  if(d.dig!==undefined) return calcDigit(d.dig);
  if(d.cmod) return calcMod(parseInt(d.cmod,10));
  if(act==="plus") return calcPlus();
  if(d.q!==undefined){ if(d.q==="0"&&calcBusy()) return calcMiss(); if(calcBusy()) return; return submitTotal(parseInt(d.q,10)); }
  if(act==="uit"){ if(calcBusy()) return; return submitTotal(lg.rem[lg.cur]); }
  if(act==="back"){ if(atc||G.input==="darts"){ kp.darts.pop(); return render(); } return calcBack(); }
  if(act==="ok"){ if(atc) return submitAtc(kp.darts.slice()); if(G.input==="darts") return submitDarts(kp.darts.slice()); return calcOk(); }
  if(d.mod){ kp.mod=parseInt(d.mod,10); return render(); }
  if(d.num) return addDart({m:kp.mod,n:parseInt(d.num,10)});
  if(d.bull!==undefined) return addDart(d.bull==="0"?{m:0,n:0}:d.bull==="25"?{m:1,n:25}:{m:2,n:25});
  if(d.atc!==undefined) return addAtc(d.atc==="0"?{m:0,n:0}:d.atc==="b1"?{m:1,n:25}:d.atc==="b2"?{m:2,n:25}:{m:parseInt(d.atc,10),n:null});
}
function onKey(e){ var t=e.target, v; if(e.key!=="Enter"||!t) return; if(t.id==="dnew") addPlayer(); else if(t.id==="dcmd"){ v=t.value; closeSheet(); runText(v); } }
function onChange(e){ var t=e.target; if(t&&t.id==="dcode"){ G.codeword=(t.value||"").trim().toLowerCase().split(/\s+/)[0]||"check"; save(); } }

document.addEventListener("click",onClick);
document.addEventListener("keydown",onKey);
document.addEventListener("change",onChange);
document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="visible"&&G.match) wake(); });
window.addEventListener("resize",function(){ if(view==="play") fitAll(); });
if(document.fonts&&document.fonts.ready&&document.fonts.ready.then) document.fonts.ready.then(function(){ if(view==="play") fitAll(); });
view=G.match?"play":"setup";
initDictation();
render();
window.DartsApp={L:L,state:function(){ return G; },voice:V};
})();
