/* Darts: rekenwerk en taal, zonder scherm. Finishes, mogelijke beurttotalen en het verstaan van commando's.
   Los te testen: in Node geeft require("./logic.js") hetzelfde object. */
var DartLogic=(function(){
    var DARTS=[], n;
    for(n=20;n>=1;n--) DARTS.push({m:3,n:n,v:3*n});
    DARTS.push({m:2,n:25,v:50}); DARTS.push({m:1,n:25,v:25});
    for(n=20;n>=1;n--) DARTS.push({m:2,n:n,v:2*n});
    for(n=20;n>=1;n--) DARTS.push({m:1,n:n,v:n});
    function val(d){ return d&&d.m?d.m*d.n:0; }
    function label(d){ if(!d||!d.m) return "Mis"; if(d.n===25) return d.m===2?"Bullseye":"Bull"; return (d.m===3?"T":d.m===2?"D":"")+d.n; }
    function say(d){ if(!d||!d.m) return "mis"; if(d.n===25) return d.m===2?"bullseye":"bull"; return (d.m===3?"triple ":d.m===2?"dubbel ":"")+d.n; }

    /* welke beurttotalen bestaan met drie pijlen */
    var POSS={};
    (function(){ var vs={0:1}, list, a, b, c; DARTS.forEach(function(d){ vs[d.v]=1; }); list=Object.keys(vs).map(Number);
      for(a=0;a<list.length;a++) for(b=0;b<list.length;b++) for(c=0;c<list.length;c++) POSS[list[a]+list[b]+list[c]]=1; })();
    function possible(t){ return !!POSS[t]; }

    /* finishes: zo min mogelijk pijlen, daarna de makkelijkste route */
    var DPREF={16:1.00,20:1.02,8:1.04,18:1.05,12:1.05,10:1.06,4:1.07,14:1.10,6:1.10,2:1.10,1:1.25};
    function cSet(d){ if(d.n===25) return d.m===2?2.2:1.6; if(d.m===3) return 1.2+(20-d.n)*0.004; if(d.m===2) return 1.3+(20-d.n)*0.004; return 0.1+(20-d.n)*0.0005; }
    function cFin(d,dbl){ if(!dbl) return cSet(d); if(d.n===25) return 2.1; return DPREF[d.n]||1.15; }
    function best(rem,k,dbl,noBull){
      var F=DARTS.filter(function(d){ return (!dbl||d.m===2)&&!(noBull&&d.m===2&&d.n===25); }), b=null, i, j, f, a, bb, r1, r2;
      function c(arr,cost){ if(!b||cost<b.cost-1e-9) b={cost:cost,darts:arr}; }
      if(k===1){ for(f=0;f<F.length;f++) if(F[f].v===rem) c([F[f]],cFin(F[f],dbl)); }
      else if(k===2){ for(i=0;i<DARTS.length;i++){ a=DARTS[i]; r1=rem-a.v; if(r1<1) continue; for(f=0;f<F.length;f++) if(F[f].v===r1) c([a,F[f]],cSet(a)+cFin(F[f],dbl)); } }
      else { for(i=0;i<DARTS.length;i++){ a=DARTS[i]; r1=rem-a.v; if(r1<2) continue; for(j=0;j<DARTS.length;j++){ bb=DARTS[j]; r2=r1-bb.v; if(r2<1) continue; for(f=0;f<F.length;f++) if(F[f].v===r2) c([a,bb,F[f]],cSet(a)+cSet(bb)+cFin(F[f],dbl)); } } }
      return b;
    }
    var cache={};
    function checkout(rem,left,dbl){
      var key=rem+"|"+left+"|"+(dbl?1:0), res=null, k, r, alt, bc;
      if(key in cache) return cache[key];
      if(rem>=1&&rem<=180&&left>=1){
        if(left>3) left=3;
        if(dbl){
          for(k=1;k<=left&&!res;k++){ r=best(rem,k,true,true)||best(rem,k,true,false); if(!r) continue;
            if(r.darts[r.darts.length-1].n===25&&k<left){ alt=best(rem,k+1,true,true); if(alt) r=alt; }
            res=r.darts; }
        } else { bc=null; for(k=1;k<=left;k++){ r=best(rem,k,false,false); if(r&&(!bc||r.cost<bc.cost-1e-9)) bc=r; } res=bc?bc.darts:null; }
      }
      return (cache[key]=res);
    }
    function minDarts(rem,dbl){ for(var k=1;k<=3;k++) if(best(rem,k,dbl,false)) return k; return null; }

    /* Nederlandse telwoorden 0 t/m 180 */
    var U=["nul","een","twee","drie","vier","vijf","zes","zeven","acht","negen","tien","elf","twaalf","dertien","veertien","vijftien","zestien","zeventien","achttien","negentien"],
        T10={2:"twintig",3:"dertig",4:"veertig",5:"vijftig",6:"zestig",7:"zeventig",8:"tachtig",9:"negentig"}, WORDNUM={};
    function nl(x){ if(x<20) return U[x]; if(x<100){ var u=x%10, t=T10[(x-u)/10]; return u?U[u]+"en"+t:t; } if(x===100) return "honderd"; return "honderd"+nl(x-100); }
    for(n=0;n<=180;n++) WORDNUM[nl(n)]=n;

    var MOD={single:1,singel:1,enkel:1,enkele:1,losse:1,dubbel:2,dubbele:2,dubbels:2,double:2,dabbel:2,triple:3,trippel:3,tripel:3,tripple:3,treble:3,trebel:3,driedubbel:3},
        MISSW={mis:1,miss:1,mist:1,gemist:1,naast:1,niks:1,niets:1,zero:1,nee:1},
        HITW={raak:1,hit:1,ja:1,goed:1,erin:1},
        BULLW={bull:1,bul:1,bulls:1,boel:1,bol:1}, EYEW={bullseye:1,bullsey:1,roos:1},
        CMD={score:"score",stand:"score",tussenstand:"score",finish:"finish",finishes:"finish",uitgooi:"finish",uitgooien:"finish",checkout:"finish",herstel:"undo",terug:"undo",correctie:"undo",undo:"undo",ongedaan:"undo",fout:"undo",volgende:"next",verder:"next"},
        CW=["check","checks","tsjek","tjek","chek","sjek","cheque","tsjech","czech","shek","sjeck","tjeck","scheck","tsjeck"];
    function norm(t){ return String(t||"").toLowerCase().replace(/[ëèé]/g,"e").replace(/[ï]/g,"i").replace(/[’'`]/g,"").replace(/[.,;:!?()\/\-]/g," ").replace(/\bbulls? eye\b/g,"bullseye").replace(/\s+/g," ").trim(); }
    function tokens(words){
      var out=[], i, w, m, v, parts, nv, nx;
      for(i=0;i<words.length;i++){ w=words[i];
        if(/^\d+$/.test(w)){ v=parseInt(w,10);
          if(v>180&&(w.length===4||w.length===6)){ parts=w.match(/\d\d/g).map(Number); if(parts.every(function(p){ return (p>=1&&p<=20)||p===25||p===50; })){ parts.forEach(function(p){ out.push({t:"num",v:p}); }); continue; } }
          out.push({t:"num",v:v}); continue; }
        if((m=/^([tds])(\d{1,2})$/.exec(w))){ out.push({t:"dart",m:m[1]==="t"?3:m[1]==="d"?2:1,n:parseInt(m[2],10)}); continue; }
        if(MOD[w]){ out.push({t:"mod",m:MOD[w]}); continue; }
        if(w in WORDNUM){ nv=WORDNUM[w]; nx=words[i+1]; if(nv===100&&nx!==undefined&&(nx in WORDNUM)&&WORDNUM[nx]>0&&WORDNUM[nx]<100){ nv+=WORDNUM[nx]; i++; } out.push({t:"num",v:nv}); continue; }
        if(BULLW[w]){ out.push({t:"bull"}); continue; }
        if(EYEW[w]){ out.push({t:"dart",m:2,n:25}); continue; }
        if(w==="tops"){ out.push({t:"dart",m:2,n:20}); continue; }
        if(w==="madhouse"){ out.push({t:"dart",m:2,n:1}); continue; }
        if(MISSW[w]){ out.push({t:"num",v:0}); continue; }
        if(HITW[w]){ out.push({t:"hit"}); continue; }
      }
      return out;
    }
    function entry(words,mode){
      var tk=tokens(words), items=[], i, t, nx, darts=[], it;
      for(i=0;i<tk.length;i++){ t=tk[i];
        if(t.t==="mod"){ nx=tk[i+1];
          if(nx&&nx.t==="num"&&nx.v>=1&&nx.v<=20){ items.push({m:t.m,n:nx.v}); i++; }
          else if(nx&&((nx.t==="num"&&nx.v===25)||nx.t==="bull")){ if(t.m===3) return {type:"error",msg:"Triple bull bestaat niet."}; items.push({m:t.m,n:25}); i++; }
          else if(mode==="atc") items.push({m:t.m,n:null});
          else return {type:"error",msg:"Na dubbel of triple hoort een getal van 1 tot 20."};
        }
        else if(t.t==="dart"){ if(t.n<1||(t.n>20&&t.n!==25)||(t.n===25&&t.m===3)) return {type:"error",msg:"Dat vak bestaat niet."}; items.push({m:t.m,n:t.n}); }
        else if(t.t==="bull") items.push({m:1,n:25});
        else if(t.t==="hit") items.push({m:1,n:null});
        else if(t.t==="num") items.push({num:t.v});
      }
      if(!items.length) return null;
      if(mode!=="atc"&&items.length===1&&items[0].num!==undefined){ if(items[0].num>180) return {type:"error",msg:"Meer dan 180 kan niet."}; return {type:"total",value:items[0].num}; }
      if(items.length>3) return {type:"error",msg:"Dat zijn meer dan drie pijlen."};
      for(i=0;i<items.length;i++){ it=items[i];
        if(it.num===undefined){ if(it.n===null&&mode!=="atc") return {type:"error",msg:"Zeg erbij welk getal."}; darts.push({m:it.m,n:it.n}); continue; }
        if(it.num===0) darts.push({m:0,n:0});
        else if(it.num>=1&&it.num<=20) darts.push({m:1,n:it.num});
        else if(it.num===25) darts.push({m:1,n:25});
        else if(it.num===50) darts.push({m:2,n:25});
        else return {type:"error",msg:it.num+" is geen vak op het bord."};
      }
      return {type:mode==="atc"?"atc":"darts",darts:darts};
    }
    function cmd(words){ for(var i=0;i<words.length;i++) if(CMD[words[i]]) return CMD[words[i]]; return null; }
    function parse(text,opts){
      opts=opts||{}; var words=norm(text).split(" ").filter(Boolean), cw={}, idx=-1, i, rest, e, c;
      CW.forEach(function(x){ cw[x]=1; }); if(opts.codeword) cw[norm(opts.codeword)]=1;
      for(i=0;i<words.length;i++) if(cw[words[i]]) idx=i;
      if(idx>=0){ rest=words.slice(idx+1); e=entry(rest,opts.mode); if(e) return e; c=cmd(rest); if(c) return {type:"cmd",cmd:c}; return {type:"error",msg:"Niet verstaan."}; }
      if(words.length&&words.length<=4&&!/\d/.test(words.join(""))){ c=cmd(words); if(c==="score"||c==="finish") return {type:"cmd",cmd:c}; }
      return null;
    }
    return {val:val,label:label,say:say,possible:possible,checkout:checkout,minDarts:minDarts,parse:parse,nl:nl};
  })();
if(typeof module!=="undefined"&&module.exports) module.exports=DartLogic;
