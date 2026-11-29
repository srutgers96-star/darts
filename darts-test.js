// Speelt de Darts-app door in jsdom: toetsen, rekenmachine-invoer, spraak (nagebootst), 1 t/m 20 en statistieken.
// Gebruik vanuit de repo-root:  npm install --no-save jsdom  en dan  node darts-test.js
// (zet node_modules/ in .gitignore). Met V=1 ervoor zie je elke controle.
const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');
const dir=__dirname;
const html=fs.readFileSync(path.join(dir,'index.html'),'utf8')
  .replace(/<link rel="stylesheet" href="style.css">/,'')
  .replace(/<script src="(logic|app)\.js"><\/script>/g,(m,f)=>'<script>'+fs.readFileSync(path.join(dir,f+'.js'),'utf8')+'</script>');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let total=0, errors=0;
const ok=(c,m)=>{ total++; if(!c){ errors++; console.log('  FAIL '+m); } else if(process.env.V) console.log('  ok   '+m); };
function boot(withClaude,ua){
  const env={spoken:[],rec:null,dict:null};
  const {ResourceLoader}=require('jsdom');
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://example.org/',resources:(ua&&ua!=='geen')?new ResourceLoader({userAgent:ua}):undefined,beforeParse(w){
    w.SpeechSynthesisUtterance=function(t){ this.text=t; };
    w.speechSynthesis={speaking:false,pending:false,getVoices(){return [{lang:'en-US'},{lang:'nl-NL'}];},cancel(){},speak(u){ env.spoken.push(u.text); setTimeout(()=>u.onend&&u.onend(),5); }};
    if(withClaude){
      const h={}; env.dict={started:[],stopped:0,h,
        api:{ start(o){ env.dict.started.push(o||null); setTimeout(()=>h.state&&h.state({state:'listening'}),5); return Promise.resolve(); }, stop(){ env.dict.stopped++; setTimeout(()=>h.state&&h.state({state:'idle',reason:'stopped'}),5); return Promise.resolve(); }, active(){return true;},
          onState(f){ h.state=f; return ()=>{}; }, onPartial(f){ h.partial=f; return ()=>{}; }, onFinal(f){ h.final=f; return ()=>{}; } }};
      w.claude={ use(name){ return new Promise(r=>setTimeout(()=>r(name==='dictation'?env.dict.api:null),20)); } };
    } else if(ua!=='geen') {
      w.SpeechRecognition=function(){ env.rec=this; this.started=0; this.start=()=>{ this.started++; this.onstart&&this.onstart(); }; this.abort=()=>{ this.onend&&this.onend(); }; };
    }
  }});
  const w=dom.window, d=w.document; w.addEventListener('error',e=>{ errors++; console.log('ERR',e.message); });
  env.w=w; env.d=d;
  env.click=sel=>{ const b=d.querySelector(sel); if(!b) throw new Error('niet gevonden: '+sel); b.click(); };
  env.type=t=>{ env.click('[data-act="menu"]'); const i=d.querySelector('#dcmd'); i.value=t; i.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true})); };
  env.menu=act=>{ env.click('[data-act="menu"]'); env.click('#sheetPanel [data-act="'+act+'"]'); };
  env.stop=()=>{ env.click('[data-act="menu"]'); env.click('#sheetPanel [data-act="stop"]'); env.click('#sheetPanel [data-act="stop"]'); };
  env.board=()=>[...d.querySelectorAll('.band')].map(x=>x.querySelector('.nm').textContent+'='+x.querySelector('.digits span').textContent+(x.classList.contains('cur')?'*':'')).join(' ');
  env.last=()=>env.spoken[env.spoken.length-1]||'';
  return env;
}
(async()=>{
  /* ---- A: gewone browser, Web Speech ---- */
  let e=boot(false); await sleep(60); let {d,click,type,board}=e; let G=e.w.DartsApp.state();
  ok(d.querySelector('h1').textContent==='Darts'&&[...d.querySelectorAll('.chip.on')].map(x=>x.textContent).join()==='1Stijn,2Ramon','startscherm met Stijn en Ramon');
  click('#dstart'); await sleep(20);
  ok(board()==='Stijn=501* Ramon=501','start 501: '+board()); ok(/Game on\. Stijn begint/.test(e.last()),'zegt game on');
  click('[data-dig="6"]'); click('[data-dig="0"]'); click('[data-act="ok"]'); ok(board()==='Stijn=441 Ramon=501*','60 via toetsen: '+board());
  click('[data-q="100"]'); ok(board()==='Stijn=441* Ramon=401','snelknop 100');
  type('check triple 20, triple 20, triple 20'); ok(board()==='Stijn=261 Ramon=401*'&&/Honderdtachtig/.test(e.last())&&!d.querySelector('#sheet').classList.contains('open'),'180 getypt via menu: '+board());
  ok(!d.querySelector('#mic').disabled,'Mic beschikbaar'); click('#mic'); ok(e.rec&&e.rec.started===1&&e.rec.lang==='nl-NL','Web Speech gestart in nl-NL'); await sleep(20);
  const say=t=>e.rec.onresult({resultIndex:0,results:[Object.assign([{transcript:t}],{isFinal:true})]});
  say('check 140'); ok(board()==='Stijn=261* Ramon=261','spraak check 140'); await sleep(20);
  say('zullen we nog een rondje doen'); ok(board()==='Stijn=261* Ramon=261','geklets genegeerd');
  say('score'); await sleep(10); ok(/Stijn 261, Ramon 261/.test(e.last()),'score voorgelezen'); await sleep(20);
  say('check 179'); await sleep(10); ok(/kan niet/.test(e.last())&&board()==='Stijn=261* Ramon=261','179 geweigerd'); await sleep(20);
  G.match.leg.rem=[81,40]; say('finish'); await sleep(10); ok(/81: triple 19, dubbel 12/.test(e.last()),'finish voorgelezen: '+e.last()); await sleep(20);
  say('check 100'); await sleep(10); ok(G.match.leg.cur===1&&/Kapot/.test(e.last())&&/Ramon, 40 over: dubbel 20/.test(e.last()),'kapot en finish volgende: '+e.last()); await sleep(20);
  ok(d.querySelector('.fin.go .tok').textContent==='D20','finishband toont D20: '+d.querySelector('.fin').textContent);
  say('check 20, 20'); await sleep(10); ok(G.match.leg.rem[1]===40&&/Kapot/.test(e.last()),'enkels uit is kapot'); await sleep(20);
  say('check herstel'); await sleep(10); ok(G.match.leg.cur===1,'herstel'); await sleep(20);
  say('check mis, tops'); await sleep(10); ok(G.match.won&&G.match.won.pi===1&&/in 8 pijlen/.test(d.querySelector('.wtxt').textContent),'uit met tops: '+d.querySelector('.wtxt').textContent); await sleep(20);
  say('check volgende'); await sleep(20); ok(!G.match&&/Ramon wint/.test(d.querySelector('.verdict b').textContent),'wedstrijd klaar: '+e.last());
  ok(JSON.stringify(G.h2h)==='{"Ramon|Stijn":{"Ramon":1,"Stijn":0}}','onderling');
  const x=G.stats.Stijn.x01, y=G.stats.Ramon.x01; ok(x.n180===1&&x.busts===1&&y.hiOut===40&&y.best501===8&&Math.abs(x.points/x.darts*3-80)<1e-9,'statistiek klopt');
  click('[data-act="stats"]'); ok(/Gemiddelde/.test(d.querySelector('#root').textContent)&&/Onderling/.test(d.querySelector('#root').textContent),'cijferscherm'); click('[data-act="back2"]');
  click('[data-act="again"]'); await sleep(10); ok(board()==='Ramon=501* Stijn=501','revanche, ander begint');
  ok(!d.querySelector('.pad'),'met de mic aan is het een groot scorebord zonder toetsen'); click('[data-act="keys"]');
  e.menu('mode'); click('#sheetPanel [data-act="close"]'); click('[data-mod="3"]'); click('[data-num="20"]');
  ok(board()==='Ramon=441* Stijn=501','per pijl telt de score live af: '+board()); click('[data-num="20"]'); click('[data-num="5"]'); ok(board()==='Ramon=416 Stijn=501*','T20 20 5: '+board());
  click('[data-act="keys"]'); ok(!d.querySelector('.pad')&&!d.querySelector('.play').classList.contains('keys'),'toetsen verbergen geeft groot bord'); click('[data-act="keys"]'); ok(!!d.querySelector('.pad'),'toetsen terug');
  G.match.leg.rem=[416,159]; type('check 159'); await sleep(10); ok(/kan niet in drie pijlen uit/.test(e.last())&&G.match.leg.cur===1,'159 uitgooien geweigerd');
  click('[data-act="keys"]'); click('[data-act="keys"]'); ok(/Geen finish op 159/.test(d.querySelector('.fin').textContent),'geen finish op 159');
  G.match.leg.rem=[416,3]; type('check 2'); await sleep(10); ok(G.match.leg.rem[1]===3&&/Kapot/.test(e.last()),'1 overhouden is kapot');
  e.menu('mode'); click('#sheetPanel [data-act="close"]'); G.match.leg.rem=[40,3]; G.match.leg.cur=0; type('check 40'); await sleep(10); ok(G.match.won&&d.querySelectorAll('[data-nd]').length===3,'uit via totaal: keuze pijlen');
  click('[data-nd="1"]'); ok(G.match.leg.hist[G.match.leg.hist.length-1].nd===1,'laatste beurt 1 pijl'); click('.wbtn [data-act="undo"]'); ok(!G.match.won&&G.match.leg.rem[0]===40,'herstel na game shot');
  e.stop(); ok(!G.match&&!!d.querySelector('#dstart'),'stoppen via menu');
  click('[data-out="0"]'); click('#dstart'); await sleep(10); G.match.leg.rem=[41,41]; type('check 20, 20, 1'); await sleep(10); ok(G.match.won,'vrij uit'); click('.wbtn [data-act="undo"]'); e.stop(); click('[data-out="1"]');
  d.querySelector('#dnew').value='Daan'; click('#dadd'); click('[data-var="301"]'); click('#dstart'); await sleep(10); ok(d.querySelector('.bands').classList.contains('n3'),'drie spelers');
  G.match.leg.rem=[301,301,32]; G.match.leg.cur=2; type('check dubbel 16'); await sleep(10); click('[data-act="next"]'); await sleep(10);
  ok(G.h2h['Daan|Ramon'].Daan===1&&G.h2h['Daan|Stijn'].Daan===1,'winnaar krijgt punt tegen ieder'); 
  click('[data-act="setup"]'); click('[data-pl="Daan"]'); click('[data-var="atc"]'); click('[data-legs="2"]'); click('#dstart'); await sleep(10);
  ok(board()==='Ramon=1* Stijn=1','1 t/m 20: '+board()); click('[data-atc="1"]'); ok(board()==='Ramon=2* Stijn=1','doel telt live op: '+board()); click('[data-atc="2"]'); click('[data-atc="3"]'); ok(board()==='Ramon=7 Stijn=1*','raak dubbel triple naar 7');
  type('check 1, mis, dubbel 2'); ok(board()==='Ramon=7* Stijn=4','getypt'); type('check 9'); await sleep(10); ok(/Doel is 7/.test(e.last()),'verkeerd getal geweigerd');
  G.match.leg.tgt=[19,20]; type('check triple'); ok(G.match.leg.tgt[0]===21,'springen mag'); type('check raak, bull, mis'); ok(G.match.leg.bulls[1]===1,'bull telt');
  type('check bullseye'); await sleep(10); ok(G.match.won&&G.match.won.pi===0,'rond met bullseye'); click('[data-act="next"]'); await sleep(10); ok(G.match.legNo===2&&G.match.leg.cur===1,'leg 2, ander begint');
  e.menu('rules'); ok(/codewoord/.test(d.querySelector('#sheetPanel').textContent),'regels'); click('#sheetPanel [data-act="close"]');
  ok(JSON.parse(e.w.localStorage.getItem('darts-state')).match.legNo===2,'bewaard in opslag');
  /* ---- B: in claude.ai, dictation ---- */
  e=boot(true); await sleep(80); ({d,click,type,board}=e); G=e.w.DartsApp.state();
  click('#dstart'); await sleep(10); ok(!d.querySelector('#mic').disabled,'Mic beschikbaar via dictation');
  click('#mic'); ok(e.dict.started.length===1&&e.dict.started[0].language==='nl','dictation.start({language:nl}) in de klik'); await sleep(20);
  ok(!d.querySelector('.pad'),'dictation aan: groot scorebord');
  ok(d.querySelector('#mic').textContent==='Luistert'&&/Luistert/.test(d.querySelector('#say').textContent),'toont luisteren');
  await sleep(450);
  e.dict.h.final({text:' Check triple 5,'}); e.dict.h.partial({text:'16'}); await sleep(300); ok(board()==='Stijn=501* Ramon=501','wacht tot de zin af is');
  e.dict.h.partial({text:''}); e.dict.h.final({text:' 16, tops.'}); await sleep(900); ok(board()==='Stijn=430 Ramon=501*','stukjes samengevoegd tot T5 16 D20 = 71: '+board()+' | '+e.last());
  await sleep(450); e.dict.h.final({text:' Wat een worp zeg.'}); await sleep(900); ok(board()==='Stijn=430 Ramon=501*','geklets genegeerd');
  e.dict.h.final({text:' Check 100.'}); await sleep(900); ok(board()==='Stijn=430* Ramon=401','check 100 via dictation: '+board());
  await sleep(450); e.dict.h.state({state:'idle',reason:'hidden'}); ok(d.querySelector('#mic').textContent==='Mic'&&/scherm weg/.test(d.querySelector('#say').textContent),'stopt netjes als het scherm weg is');
  click('#mic'); await sleep(20); click('#mic'); ok(e.dict.stopped===1,'mic uit roept stop aan');
  e.menu('listen'); click('#sheetPanel [data-act="close"]'); ok(G.listen==='tap','luisteren per tik gekozen');
  await sleep(450); d.querySelector('.band').click(); ok(e.dict.started.length===3,'tik op het bord start de dictatie'); await sleep(20);
  e.dict.h.final({text:' check 60'}); await sleep(900); ok(e.dict.stopped===2&&G.match.leg.hist.length===3,'per tik: na de beurt stopt hij vanzelf: gestopt '+e.dict.stopped+', beurten '+G.match.leg.hist.length);
  /* ---- C: Android, geweigerde microfoon, per tik ---- */
  e=boot(false,'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'); await sleep(60); ({d,click,type,board}=e); G=e.w.DartsApp.state();
  click('#dstart'); await sleep(10); click('#mic'); ok(e.rec.continuous===false&&e.rec.started===1,'Android: losse zinnen in plaats van doorlopend');
  ok(!d.querySelector('.pad'),'mic aan: groot bord'); e.rec.onerror({error:'not-allowed'}); e.rec.onend();
  ok(/Geen toegang tot de microfoon/.test(d.querySelector('#say').textContent)&&/not-allowed/.test(d.querySelector('#say').textContent)&&!!d.querySelector('.pad')&&d.querySelector('#mic').textContent==='Mic','geweigerd: duidelijke melding en toetsen terug: '+d.querySelector('#say').textContent);
  await sleep(350); ok(e.rec.started===1,'na weigering geen herstartlus');
  click('#mic'); await sleep(20); const say2=t=>e.rec.onresult({resultIndex:0,results:[Object.assign([{transcript:t}],{isFinal:true})]});
  await sleep(450); say2('check 60'); say2('check 60'); ok(board()==='Stijn=441 Ramon=501*','dubbel gemelde zin telt maar één keer: '+board());
  e.rec.onend(); await sleep(450); ok(e.rec.started>=3,'doorlopend: herstart na elke zin ('+e.rec.started+')');
  e.menu('listen'); click('#sheetPanel [data-act="close"]'); const st0=e.rec.started; click('#mic'); ok(e.rec.started===st0+1,'per tik: start');
  await sleep(450); say2('check 100'); e.rec.onend(); await sleep(450); ok(board()==='Stijn=441* Ramon=401'&&e.rec.started===st0+1&&d.querySelector('#mic').textContent==='Mic','per tik: één beurt en dan uit');
  /* ---- D: rekenmachine, geen spraak beschikbaar ---- */
  e=boot(false,'geen'); await sleep(60); ({d,click,type,board}=e); G=e.w.DartsApp.state();
  click('#dstart'); await sleep(10);
  const keys=seq=>seq.split(' ').forEach(k=>{ if(k==='T') click('[data-cmod="3"]'); else if(k==='D') click('[data-cmod="2"]'); else if(k==='+') click('[data-act="plus"]'); else if(k==='OK') click('.pad [data-act="ok"]'); else if(k==='<') click('.pad [data-act="back"]'); else if(k==='M') click('[data-q="0"]'); else click('[data-dig="'+k+'"]'); });
  const disp=()=>d.querySelector('.kdisp')?d.querySelector('.kdisp').textContent.replace(/\s+/g,' '):'';
  const lastRec=()=>{ const h=G.match.leg.hist; return h[h.length-1]; };
  ok(d.querySelector('#mic').style.display==='none'&&d.querySelector('.bar').classList.contains('nomic')&&d.querySelector('#say').classList.contains('off'),'zonder spraak: geen Mic-knop en geen spraakstrook');
  keys('8 5'); ok(/85/.test(disp())&&/nog 416/.test(disp()),'totaal typen toont rest: '+disp()); keys('OK'); ok(board()==='Stijn=416 Ramon=501*'&&lastRec().darts===null,'85 OK is beurttotaal');
  keys('T 2 0'); ok(board()==='Stijn=416 Ramon=441*'&&/T20 \+ …/.test(disp())&&/= 60, nog 441/.test(disp()),'Triple 20 rekent meteen en telt live af: '+disp()+' | '+board());
  keys('5 + 1'); ok(/T20 \+ 5 \+ 1/.test(disp())&&/= 66, nog 435/.test(disp()),'som zichtbaar: '+disp()); keys('OK');
  ok(board()==='Stijn=416* Ramon=435'&&lastRec().darts.length===3&&lastRec().total===66,'T20 + 5 + 1 = 66 geboekt als drie pijlen');
  keys('2 0 T 1 9 T 1 2 D'); ok(board()==='Stijn=275 Ramon=435*'&&lastRec().total===141&&lastRec().darts.map(x=>x.m).join()==='3,3,2','achteraf Triple of Dubbel, na drie pijlen vanzelf geboekt: '+board());
  keys('6 0 + 4 5'); ok(/60 \+ 45/.test(disp())&&/= 105, nog 330/.test(disp()),'vrije som: '+disp()); keys('OK'); ok(board()==='Stijn=275* Ramon=330'&&lastRec().darts===null&&lastRec().total===105,'60 + 45 geboekt als totaal 105');
  keys('6 0 T'); await sleep(10); ok(G.match.leg.cur===0&&/Triple kan alleen/.test(d.querySelector('#say').textContent)&&!d.querySelector('#say').classList.contains('off')&&/60/.test(disp()),'Triple op 60 geweigerd met melding: '+d.querySelector('#say').textContent);
  keys('< <'); ok(/Stijn gooit/.test(disp()),'wissen maakt leeg: '+disp());
  keys('T 2 3'); ok(/T2 \+ 3/.test(disp()),'Triple 2 en dan 3 splitst vanzelf: '+disp()); keys('< < <'); ok(/Stijn gooit/.test(disp()),'terug naar leeg');
  keys('D 2 5'); ok(/Bullseye/.test(disp())&&/= 50/.test(disp()),'Dubbel 25 is bullseye: '+disp()); keys('M'); ok(/Bullseye \+ Mis/.test(disp()),'Mis als pijl: '+disp()); keys('2 5 OK'); ok(board()==='Stijn=200 Ramon=330*'&&lastRec().total===75,'bullseye, mis, bull = 75: '+board());
  keys('1 8 0 OK'); ok(board()==='Stijn=200* Ramon=150','180 als totaal');
  G.match.leg.rem=[40,150]; keys('2 0 + 2 0 +'); await sleep(10); ok(lastRec().bust&&G.match.leg.rem[0]===40&&G.match.leg.cur===1,'40 met twee enkels is kapot en boekt vanzelf');
  keys('2 6 OK'); G.match.leg.rem=[40,124]; keys('D 2 0'); await sleep(10); ok(G.match.won&&G.match.won.pi===0&&lastRec().nd===1&&!d.querySelector('[data-nd]'),'Dubbel 20 gooit uit met 1 pijl, zonder navraag');
  click('.wbtn [data-act="undo"]'); keys('1 6 + 2 4 OK'); ok(lastRec().darts===null&&lastRec().total===40&&G.match.won,'16 + 24 telt als som, uit via totaal');
  click('.wbtn [data-act="undo"]'); keys('T 1'); ok(/T1/.test(disp())&&G.match.leg.hist.length&&!G.match.won,'Triple 1 wacht op meer: '+disp()); keys('+ 3'); ok(/T1 \+ 3/.test(disp()),'plus sluit hem af: '+disp()); click('.bar [data-act="undo"]'); ok(/Stijn gooit/.test(disp()),'Herstel wist eerst de invoer');
  console.log(errors?('\nFOUTEN: '+errors+' van '+total):('\nalles groen, '+total+' controles'));
})();
