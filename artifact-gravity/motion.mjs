import { createSound } from "./sound.mjs";

const PARTS = ["deck","disc","arm","mount","lamp","tail","star","knob","next","toggle", ...Array.from({length:5}, (_, i) => "wave"+(i+1))];
const RPM = 1/5; // deg / ms = 33 1/3 RPM
const ease = (t) => t*t*(3-2*t);
const integral = (t) => t*t*t*(1-t/2);
const out = (t) => 1-(1-t)**3;
const clamp = (t) => Math.max(0, Math.min(1, t));
const mix = (a,b,t) => a + (b-a)*t;
const fmt = (n) => Number(n.toFixed(4));
const modulo = (n,d) => (n%d+d)%d;

// Affine transforms from the node up through layout wrappers. BCR corners recover
// the translation without relying on offsetParent chains or fixed screen dimensions.
function linearTransform(node) {
  let total = new DOMMatrix();
  for (let at=node; at; at=at.parentElement) {
    const css = getComputedStyle(at).transform;
    if (css !== "none") {
      const m = new DOMMatrix(css);
      total = new DOMMatrix([m.a,m.b,m.c,m.d,0,0]).multiply(total);
    }
  }
  return total;
}

function frameFor(node) {
  const m=linearTransform(node), r=node.getBoundingClientRect();
  const wx=m.a*node.offsetWidth, wy=m.b*node.offsetWidth;
  const hx=m.c*node.offsetHeight, hy=m.d*node.offsetHeight;
  return {
    m,
    x:r.left-Math.min(0,wx,hx,wx+hx),
    y:r.top-Math.min(0,wy,hy,wy+hy),
  };
}

function pointInRoot(root, node, x, y) {
  const outer=frameFor(root), local=frameFor(node);
  const u=local.x+local.m.a*x+local.m.c*y-outer.x;
  const v=local.y+local.m.b*x+local.m.d*y-outer.y;
  const inv=outer.m.inverse();
  return [
    u*inv.a+v*inv.c-root.clientLeft+root.scrollLeft,
    u*inv.b+v*inv.d-root.clientTop+root.scrollTop,
  ];
}

export function createMotion(root) {
  const part=Object.fromEntries(PARTS.map((key) => {
    const el=root.querySelector(`[data-ag="${key}"]`);
    if (!el) throw new TypeError(`Artifact Gravity missing [data-ag="${key}"]`);
    return [key,el];
  }));
  const save=new Map(PARTS.map((key)=>[key,Object.fromEntries(
    ["transform","transform-origin","opacity","filter"].map(p=>[
      p,[part[key].style.getPropertyValue(p),part[key].style.getPropertyPriority(p)]
    ])
  )]));
  const oldTrack=root.getAttribute("data-track");
  const oldFilter=getComputedStyle(part.arm).filter;
  const fxShadow=oldFilter === "none" ? "" : oldFilter+" ";
  const sound=createSound();

  const val={
    deckY:0, deckScale:1, deckAlpha:1, discX:0, discY:0, discScale:1, discAlpha:1,
    armAlpha:1, mountAlpha:1, lift:0, sweep:0, lamp:.38, tail:0, starAlpha:0,
    starBlend:0, starSize:1, next:0, toggle:0, knob:0,
    w1:0,w2:0,w3:0,w4:0,w5:0,
  };
  const tweens=new Map();
  const written=new Map();
  function css(key,prop,value) {
    const slot=key+"/"+prop;
    if (written.get(slot)===value) return;
    written.set(slot,value);
    part[key].style.setProperty(prop,value);
  }

  let t=0, theta=0, track=1, variant2=1, variant4=1;
  let rate={from:0,to:0,start:0,end:0};
  let starTarget="free";
  let job=null, raf=0, previous=null, paused=false, dead=false, quiet=false;
  let audioDirty=false;
  const voices=new Set();
  const waveEpoch=[0,0,0,0,0,0];
  let stack=false;

  function set(k,v) { tweens.delete(k); val[k]=v; }
  function to(k,v,ms,curve=ease) { tweens.set(k,{a:val[k],b:v,t,end:t+ms,curve}); }
  function speed(at) {
    if (rate.end===rate.start) return rate.to;
    return mix(rate.from,rate.to,ease(clamp((at-rate.start)/(rate.end-rate.start))));
  }
  function angularIntegral(at) {
    const span=rate.end-rate.start, c=clamp(span ? (at-rate.start)/span : 1);
    return rate.from*span*c + (rate.to-rate.from)*span*integral(c) + rate.to*Math.max(0,at-rate.end);
  }
  function drive(target,ms) { rate={from:speed(t),to:target,start:t,end:t+ms}; }
  function advance(to) {
    theta += angularIntegral(to)-angularIntegral(t);
    t=to;
    for (const [name, a] of tweens) {
      const x=clamp((t-a.t)/(a.end-a.t));
      val[name]=mix(a.a,a.b,a.curve(x));
      if (x===1) tweens.delete(name);
    }
  }

  function show(id) {
    track=id;
    root.dataset.track=String(id);
  }
  function wave(i,v,ms=0) {
    const k="w"+i;
    if (v>0 && val[k]===0) waveEpoch[i]=t;
    if (ms) to(k,v,ms);
    else set(k,v);
  }
  function mixState(isStack, ids) {
    stack=isStack;
    voices.clear();
    for(const n of ids) voices.add(n);
    audioDirty=true;
  }
  function solo(id) {
    mixState(false,[id]);
    for(let i=1;i<=5;i++)wave(i,id===i?.88:0,110);
    if (!quiet) sound.only(id);
  }
  function silence() {
    mixState(false,[]);
    for(let i=1;i<=5;i++)wave(i,0,95);
    if (!quiet) sound.clear(true);
  }
  function residual(n) {
    stack=true;
    voices.add(n);
    audioDirty=true;
    wave(n,.98,90);
    if (!quiet) sound.residual(n);
  }
  function cut(n) {
    voices.delete(n);
    audioDirty=true;
    wave(n,0,105);
    if (!quiet) sound.cut(n);
  }
  function hit(name) { if (!quiet) sound.hit(name); }

  function syncAudio() {
    if(!audioDirty) return;
    sound.clear(true);
    if(stack)for(const n of voices)sound.residual(n,.16);
    else if(voices.size) sound.only(voices.values().next().value);
    audioDirty=false;
  }

  function press(name, down=1) { to(name,down,50,out); }
  function release(name) { to(name,0,95,out); }
  function up(ms=275, angle=-9.5) { to("lift",1,ms,out);to("sweep",angle,ms,out); }
  function armApproach(ms, gap=.14) { to("lift",gap,ms,out);to("sweep",-1.1,ms); }
  function armLand(ms, curve=ease) { to("lift",0,ms,curve);to("sweep",0,ms,curve); }
  function inertia(ms=1050) { drive(0,ms); }
  function playTurntable() { drive(RPM,470); }
  function tailFlick() { to("tail",22,265,ease); }
  function tailDrag() { to("tail",31,185,ease); }
  function tailReturn() { to("tail",0,240,out); }

  function starTo(which, ms) {
    starTarget=which;
    set("starBlend",0);
    to("starBlend",1,ms);
    to("starAlpha",1,Math.min(ms,110));
    to("starSize",1,ms);
  }
  function starAway(ms) {
    to("starBlend",0,ms,out);
    to("starAlpha",0,ms,out);
    to("starSize",.76,ms);
  }

  function slideRecord(id, shift=17, ms=174) {
    show(id);
    set("discX",shift);set("discScale",.975);set("discAlpha",.55);
    to("discX",0,ms,out);to("discScale",1,ms,out);to("discAlpha",1,ms,out);
  }

  function paint() {
    css("deck","transform",`translateY(${fmt(val.deckY)}px) scale(${fmt(val.deckScale)})`);
    css("deck","opacity",String(fmt(val.deckAlpha)));
    css("disc","transform",`translate(${fmt(val.discX)}%, ${fmt(val.discY)}%) rotate(${fmt(modulo(theta,360))}deg) scale(${fmt(val.discScale)})`);
    css("disc","opacity",String(fmt(val.discAlpha)));

    // The mount does not move. Compress the projection about the pivot while the arm
    // is up so the left-bottom tip stays above its resting plane throughout the arc.
    const dx=-.70*part.arm.offsetWidth;
    const dy=.70*part.arm.offsetHeight;
    const radians=val.sweep*Math.PI/180;
    const liftPx=Math.min(12, dy*.29)*val.lift;
    const stretch=dy ? Math.max(.16, (dy-liftPx-Math.sin(radians)*dx)/(Math.cos(radians)*dy)) : 1;
    css("arm","transform",`rotate(${fmt(val.sweep)}deg) scaleY(${fmt(stretch)})`);
    css("arm","opacity",String(fmt(val.armAlpha)));
    css("arm","filter",`${fxShadow}drop-shadow(1px ${fmt(1+val.lift*7)}px ${fmt(1+val.lift*2)}px rgba(29,18,13,${fmt(.44-.20*val.lift)}))`);
    css("mount","opacity",String(fmt(val.mountAlpha)));
    css("lamp","opacity",String(fmt(val.lamp)));
    css("tail","transform",`rotate(${fmt(val.tail)}deg)`);
    css("knob","transform",`rotate(${fmt(val.knob)}deg)`);
    for (const key of ["next","toggle"]) {
      css(key,"transform",`translateY(${fmt(val[key]*2.8)}px) scale(${fmt(1-val[key]*.045)})`);
    }
    for (let n=1;n<=5;n++) {
      const strength=val["w"+n];
      const time=(t-waveEpoch[n])/1000;
      // The rain has a unique rising/falling triplet; it is identical for all three wrong queues.
      const shape=n===2
        ? .32+.18*(Math.sin(time*33)+1)+.17*(Math.sin(time*17+1)+1)
        : .49+.28*Math.sin(time*(8+2*n)+n)+.13*Math.cos(time*(14+n));
      const y=.095+strength*.86*shape;
      css("wave"+n,"transform",`scaleY(${fmt(y)})`);
      css("wave"+n,"opacity",String(fmt(.34+strength*.66)));
    }
    if (val.starAlpha>0) {
      const from=[root.clientWidth*.79,root.clientHeight*.23];
      const target=starTarget==="needle"
        ? pointInRoot(root,part.arm,.15*part.arm.offsetWidth,.85*part.arm.offsetHeight)
        : starTarget==="free" ? [root.clientWidth*.84,root.clientHeight*.19]
        : pointInRoot(root,part[starTarget],part[starTarget].offsetWidth/2,part[starTarget].offsetHeight/2);
      const x=mix(from[0],target[0],val.starBlend) - part.star.offsetWidth/2;
      const y=mix(from[1],target[1],val.starBlend) - part.star.offsetHeight/2;
      css("star","transform",`translate(${fmt(x)}px, ${fmt(y)}px) scale(${fmt(val.starSize)})`);
    }
    css("star","opacity",String(fmt(val.starAlpha)));
  }

  // Compose finite actions on one show clock. The disc and Web Audio may continue
  // under dialogue; neither is a prerequisite for a cue promise to settle.
  function timeline(cue,picks) {
    const events=[];
    let end=0;
    const at=(ms,fn)=>{events.push([ms,fn]);end=Math.max(end,ms);};
    const until=(ms)=>{end=Math.max(end,ms);};
    const next=(a)=>{at(a,()=>{press("next");hit("button");});at(a+75,()=>release("next"));};
    const toggle=(a)=>{at(a,()=>{press("toggle");hit("button");});at(a+80,()=>release("toggle"));};
    const slide=(a,id,shift=15,ms=176)=>{at(a,()=>{slideRecord(id,shift,ms);hit("slide");});until(a+ms);};
    const contact=(a,id,kind,lead=0)=>{
      at(a,()=>hit(kind));
      if(id)at(a+lead,()=>solo(id));
    };
    const third=(a,id)=>{
      at(a,()=>armApproach(220,.13));
      at(a+220,()=>armLand(210));
      contact(a+430,id,"drop3",135);
      until(a+660);
    };
    const select=()=>picks[0]===1?5:3;

    switch(cue) {
      case "join":
        at(0,()=>{show(1);starTo("free",130);});
        at(235,()=>starAway(180));
        until(415);
        break;
      case "list":
        at(0,()=>{show(1);solo(1);});
        break;
      case "queue": case "drag": case "remove":
        next(40);
        at(155,()=>{show(cue==="queue"?5:3);solo(2);});
        until(415);
        break;
      case "queueFixed":
        at(0,()=>{
          show(1);
          mixState(false,[select()]);
          wave(1,.88,80);wave(2,0,70);
          if (!quiet) sound.splice(1,select(),.22);
        });
        at(226,()=>{
          show(select());
          wave(1,0,65);wave(select(),.88,85);
        });
        until(440);
        break;
      case "swap": case "private":
        break; // The surrounding chat and the avatar swap are owned by the interface.
      case "deck":
        at(0,()=>{
          silence();show(1);theta=0;drive(0,0);
          set("deckY",10);set("deckScale",.988);set("deckAlpha",0);
          set("discX",-45);set("discY",-8);set("discAlpha",0);set("discScale",.94);
          set("lift",1);set("sweep",-9.5);set("armAlpha",1);set("mountAlpha",1);
          to("deckY",0,520);to("deckScale",1,520);to("deckAlpha",1,420);
          to("discAlpha",1,260);
        });
        at(160,()=>{to("discX",0,490,out);to("discY",0,490,out);to("discScale",1,490,out);hit("slide");});
        at(560,playTurntable);
        until(1040);
        break;
      case "classic": {
        variant2=1;
        // Coast to the upright label reference, stopping just shy of twelve.
        // The initial phase depends on how long the neighbouring lines were read.
        let distance=modulo(351-theta,360);
        if(distance<48) distance+=360;
        const span=2*distance/Math.max(speed(t),RPM*.40);
        const target=theta+distance;
        toggle(0);
        at(0,()=>inertia(span));
        at(span,()=>{theta=target;drive(0,0);});
        until(span);
        break;
      }
      case "lamp":
        variant2=2;
        at(0,()=>to("lamp",.98,630));
        until(690);
        break;
      case "cat":
        variant2=3;
        at(60,tailFlick);
        at(330,tailDrag);
        at(544,tailReturn);
        until(790);
        break;
      case "drop1":
        at(0,()=>{if (speed(t)<RPM*.85) playTurntable();armLand(250,(v)=>v*v);});
        contact(250,0,"drop1");
        at(255,()=>{to("lift",.16,65,out);to("sweep",-1.0,65,out);});
        at(324,()=>armLand(105,out));
        until(520);
        break;
      case "drop2":
        at(0,()=>up(230,-8.5));
        at(248,()=>armApproach(250,.18));
        at(498,()=>armLand(143,out));
        contact(641,0,"drop2");
        until(740);
        break;
      case "drop3":
        at(0,()=>up(215,-7.5));
        third(240,1);
        break;
      case "single":
        next(0);
        at(0,()=>{silence();up(260);});
        slide(275,2,18);
        third(455,2);
        break;
      case "five":
        at(0,()=>{silence();up(230);playTurntable();});
        for(let i=1;i<=5;i++){
          const ms=(i-1)*112+55;
          next(ms);slide(ms,i,i%2?10:-10,105);
          at(ms+15,()=>residual(i));
        }
        at(700,()=>{for(let i=1;i<=5;i++)wave(i,.55,350);});
        until(1060);
        break;
      case "four":
        toggle(0);
        at(70,()=>{
          cut(5);
          // Refresh only the remaining four. The audio bus expires residuals
          // during long reading pauses, without erasing their visible evidence.
          for(let i=1;i<=4;i++){
            voices.add(i);
            audioDirty=true;
            if(!quiet) sound.keepResidual(i);
          }
        });
        until(360);
        break;
      case "volume":
        toggle(0);
        at(80,()=>residual(5));
        at(230,()=>{
          to("knob",-114,510);
          wave(5,0,510);
          voices.delete(5);
          audioDirty=true;
          if(!quiet) sound.muteFifth(.51);
        });
        until(800);
        break;
      case "bare":
        at(0,()=>{
          silence();up(190);to("armAlpha",0,290);to("mountAlpha",0,290);to("knob",0,300);
        });
        until(345);
        break;
      case "bareTest":
        at(0,()=>{silence();playTurntable();});
        next(0);slide(85,1,12,145);
        next(180);slide(255,2,15,140);
        next(355);slide(430,3,18,155);
        at(585,()=>solo(3));
        until(760);
        break;
      case "restore":
        at(0,()=>{
          set("lift",.19);set("sweep",-1.1);
          to("armAlpha",1,290);to("mountAlpha",1,290);armLand(300);
        });
        until(355);
        break;
      case "lift":
        next(0);
        at(45,()=>{silence();up(315);});
        until(390);
        break;
      case "hold":
        next(0);slide(100,4,17,242);
        // No contact scheduled by this cue. Later dialogue can last indefinitely.
        until(420);
        break;
      case "land":
        next(0);next(126);next(252);
        slide(76,5,13,130);slide(198,1,-13,130);slide(324,2,16,182);
        third(520,2);
        break;
      case "sway":
        variant4=1;
        next(0);at(0,()=>{silence();up(250);});slide(250,3,22,220);
        at(300,()=>to("sweep",-13.5,140,out));
        at(442,()=>to("sweep",-7.3,178));
        third(635,3);
        break;
      case "beat":
        variant4=2;
        next(0);at(0,()=>{silence();up(250);});slide(260,1,17,220);
        third(510,1);
        break;
      case "paw":
        variant4=3;
        next(0);at(0,()=>{silence();up(240);});slide(220,3,20,215);
        at(310,()=>starTo("needle",285));
        at(635,()=>to("starSize",1.13,180));
        at(835,()=>starAway(245));
        third(1050,3);
        break;
      case "demo": {
        const r2=picks[1]??variant2, r4=picks[3]??variant4;
        const final=r4===2?1:5;
        at(0,()=>{
          silence();up(255);playTurntable();
          if(r2===2)to("lamp",.98,360);
          if(r2===3)tailFlick();
        });
        if(r2===3){
          at(266,tailDrag);
          at(485,tailReturn);
        }
        next(15);next(200);next(385);
        slide(130,3,14,150);slide(295,4,-12,150);slide(478,final,18,178);
        if(r4===1){
          at(465,()=>to("sweep",-13,102));
          at(567,()=>to("sweep",-7.5,156));
        }
        if(r4===3){
          at(435,()=>starTo("needle",216));
          at(770,()=>starAway(240));
        }
        const landing=r4===3?1010:760;
        third(landing,final);
        toggle(landing+930);
        at(landing+970,()=>{silence();up(300);inertia(r2===1?1290:1030);});
        until(landing+2300);
        break;
      }
      case "again": {
        const id=track;
        at(0,()=>{playTurntable();armLand(220);});
        at(225,()=>solo(id));
        // The cat deliberately leaves air after each stop; play never overlaps the coast.
        for(const a of [480,2040]){
          at(a-175,()=>starTo("toggle",160));
          toggle(a);
          at(a+40,()=>{silence();up(280);inertia(745);});
          at(a+905,()=>to("starSize",1.12,100));
          toggle(a+1010);
          at(a+1050,()=>{playTurntable();armLand(260);});
          at(a+1320,()=>{solo(id);starAway(165);});
        }
        until(3675);
        break;
      }
      case "last": {
        const live=speed(t);
        const after=theta+(live>0?180:0);
        at(0,()=>{
          silence();up(380);
          // Introduce no acceleration: a smooth fall from the current speed integrates
          // exactly to half a turn. Let the coast outlive this cue and the next lines.
          const duration=live>0?360/live:0;
          rate={from:live,to:0,start:t,end:t+duration};
          set("lastTarget",after);
        });
        toggle(0);
        until(455);
        break;
      }
      case "end": {
        const left=Math.max(0,rate.end-t);
        at(0,()=>{silence();set("starAlpha",0);});
        at(left,()=>{
          if (val.lastTarget!==undefined) theta=val.lastTarget;
          drive(0,0);
          set("next",0);set("toggle",0);set("tail",0);
        });
        until(left+95); // allow the final visual envelope to settle and ensure no RAF remains
        break;
      }
      default: throw new RangeError(`Unknown Artifact Gravity cue ${cue}`);
    }
    return {events:events.sort((a,b)=>a[0]-b[0]),end};
  }

  function advanceShow(target,fast=false) {
    quiet=fast;
    audioDirty=false;
    if (job) {
      const current=job;
      const cap=Math.min(target,current.until);
      while(current.i<current.events.length && current.start+current.events[current.i][0]<=cap){
        const [offset,fn]=current.events[current.i++];
        advance(current.start+offset);
        fn();
      }
      advance(cap);
      if(t>=current.until){
        job=null;
        if(fast && current.name==="last" && rate.end>t) advance(rate.end);
        if(fast && current.name==="queueFixed") audioDirty=true;
        if(fast) syncAudio();
        current.resolve();
      }
    }
    if(target>t) advance(target);
    quiet=false;
    paint();
  }

  function active() {
    return !!job || !!tweens.size || speed(t)>0 || rate.end>t ||
      val.w1+val.w2+val.w3+val.w4+val.w5>0.0001;
  }
  function tick(now) {
    raf=0;
    if (dead || paused) return;
    const delta=previous===null?0:now-previous;
    previous=now;
    if(delta>=0)advanceShow(t+delta);
    requestTick();
  }
  function requestTick() {
    if(!raf && !paused && !dead && active())raf=requestAnimationFrame(tick);
    if(!raf)previous=null;
  }
  function stopTick() { if(raf)cancelAnimationFrame(raf);raf=0;previous=null; }

  function finish() {
    if(job) advanceShow(job.until,true);
    if(!active()) stopTick();
    else requestTick();
  }
  function play(cue,picks=[]) {
    if(dead)return Promise.resolve();
    if(job)finish();
    const score=timeline(cue,picks);
    const result=new Promise((resolve)=>{
      job={name:cue,events:score.events,start:t,until:t+score.end,i:0,resolve};
    });
    advanceShow(t);
    requestTick();
    return result;
  }
  function pause() {
    if(dead||paused)return;
    paused=true;
    stopTick();
    return sound.pause();
  }
  function resume() {
    if(dead||!paused)return;
    paused=false;
    requestTick();
    return sound.resume();
  }

  css("arm","transform-origin","85% 15%");
  css("disc","transform-origin","50% 50%");
  css("tail","transform-origin","15% 82%");
  css("star","transform-origin","50% 50%");
  for(let i=1;i<=5;i++)css("wave"+i,"transform-origin","50% 50%");
  show(1);
  paint();
  const resize=new ResizeObserver(()=>{if(!dead)paint();});
  for(const el of [root,part.arm,part.star])resize.observe(el);

  function destroy() {
    if(dead)return;
    dead=true;
    stopTick();
    resize.disconnect();
    if(job) {job.resolve();job=null;}
    tweens.clear();
    for(const [key,s] of save)for(const [p,[v,priority]] of Object.entries(s)){
      if(v)part[key].style.setProperty(p,v,priority);
      else part[key].style.removeProperty(p);
    }
    if(oldTrack===null)root.removeAttribute("data-track");
    else root.setAttribute("data-track",oldTrack);
    return sound.destroy();
  }

  return { unlock:sound.unlock, setVolume:sound.setVolume, play, finish, pause, resume, destroy };
}
