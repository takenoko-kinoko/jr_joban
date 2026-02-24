// 配線略図.net 風の“デフォルメ配線図”をコード生成して、その上にODPT列車を重ねる（常磐線 上野〜羽鳥）
// 目標：ユーザー提示スクショ(2,3枚目)程度の簡略デフォルメ（1枚目より崩して表示）

const KEY_URL = "jr_odpt_train_url";

const TRAIN_TYPE_JA = {
  Local:"普", Rapid:"快", CommuterRapid:"通快", SpecialRapid:"特快", LimitedExpress:"特急", Express:"急"
};
function shortType(typeId){
  if(!typeId) return "";
  const key = String(typeId).split(":").slice(-1)[0];
  return TRAIN_TYPE_JA[key] || key;
}
function delayMin(sec){
  const s = Number(sec||0);
  if(!s || s<=0) return 0;
  return Math.round(s/60);
}
function setStatus(msg){ document.getElementById("status").textContent = msg; }
function loadApiUrl(def){ return localStorage.getItem(KEY_URL) || def; }
function saveApiUrl(v){ localStorage.setItem(KEY_URL, v); }

function svgEl(doc, tag){ return doc.createElementNS("http://www.w3.org/2000/svg", tag); }
function line(doc, g, x1,y1,x2,y2, w){
  const l=svgEl(doc,"line");
  l.setAttribute("x1",x1);l.setAttribute("y1",y1);l.setAttribute("x2",x2);l.setAttribute("y2",y2);
  l.setAttribute("stroke","#000");l.setAttribute("stroke-width",String(w));
  l.setAttribute("stroke-linecap","round");
  g.appendChild(l);
  return l;
}
function path(doc,g,d,w){
  const p=svgEl(doc,"path");
  p.setAttribute("d",d);p.setAttribute("fill","none");
  p.setAttribute("stroke","#000");p.setAttribute("stroke-width",String(w));
  p.setAttribute("stroke-linecap","round");p.setAttribute("stroke-linejoin","round");
  g.appendChild(p);
  return p;
}
function rect(doc,g,x,y,w,h,strokeW=2){
  const r=svgEl(doc,"rect");
  r.setAttribute("x",String(x));r.setAttribute("y",String(y));
  r.setAttribute("width",String(w));r.setAttribute("height",String(h));
  r.setAttribute("fill","none");r.setAttribute("stroke","#000");r.setAttribute("stroke-width",String(strokeW));
  g.appendChild(r);
  return r;
}
function text(doc,g,x,y,s, size=16, weight=900, anchor="middle"){
  const t=svgEl(doc,"text");
  t.setAttribute("x",String(x));t.setAttribute("y",String(y));
  t.setAttribute("font-size",String(size));
  t.setAttribute("font-weight",String(weight));
  t.setAttribute("text-anchor",anchor);
  t.textContent=s;
  g.appendChild(t);
  return t;
}
function dashSep(doc,g,y,w){
  const l=svgEl(doc,"line");
  l.setAttribute("x1","0");l.setAttribute("y1",String(y));
  l.setAttribute("x2",String(w));l.setAttribute("y2",String(y));
  l.setAttribute("stroke","#000");l.setAttribute("stroke-width","1");
  l.setAttribute("stroke-dasharray","6 6");
  g.appendChild(l);
}
function turnout(doc,g,x,yFrom,yTo,len,w){
  // straight + diverge
  path(doc,g,`M ${x} ${yFrom} L ${x+len} ${yTo}`, w);
}
function crossoverX(doc,g,x,yTop,yBot,span,w){
  path(doc,g,`M ${x} ${yTop} L ${x+span} ${yBot}`, w);
  path(doc,g,`M ${x} ${yBot} L ${x+span} ${yTop}`, w);
}
function fanYard(doc,g,x,y,dir,count,spacing,len,w){
  // dir: +1 down, -1 up
  for(let i=0;i<count;i++){
    const yy = y + dir*(i*spacing);
    path(doc,g,`M ${x} ${y} L ${x+len} ${yy} L ${x+len+120} ${yy}`, w);
  }
}

async function loadTopology(){
  const res = await fetch("topology.json", {cache:"no-store"});
  if(!res.ok) throw new Error("topology.json を読めません");
  return await res.json();
}

function buildStationsIndex(top){
  const nameToOdpt = new Map(top.stations.map(s=>[s.name, s.odpt]));
  const odptToName = new Map(top.stations.map(s=>[s.odpt, s.name]));
  return {nameToOdpt, odptToName};
}

function buildDiagram(top){
  const svg=document.getElementById("diagram");
  const doc=svg.ownerDocument;

  while(svg.firstChild) svg.removeChild(svg.firstChild);
  const gTracks=svgEl(doc,"g"); gTracks.setAttribute("id","tracks");
  const gOver=svgEl(doc,"g"); gOver.setAttribute("id","overlay");
  const gTrains=svgEl(doc,"g"); gTrains.setAttribute("id","trains");
  svg.appendChild(gTracks); svg.appendChild(gOver); svg.appendChild(gTrains);

  const geom=top.geom;
  const bandH=geom.bandHeight;

  // compute per-band width by station count
  let maxStations = 0;
  for(const b of top.bands) maxStations = Math.max(maxStations, b.stations.length);
  const W = geom.left + (maxStations-1)*geom.dx + geom.rightPad;
  const H = top.bands.length*bandH + 40;

  svg.setAttribute("width", String(W));
  svg.setAttribute("height", String(H));
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  const stationPos = new Map(); // odpt -> {x, yUp, yDown, bandId}
  const {nameToOdpt} = buildStationsIndex(top);

  top.bands.forEach((b, bi)=>{
    const yBase = 40 + bi*bandH;
    const yUp = yBase + 70;
    const yDown = yUp + geom.trackGap;

    // dashed separator below band
    if(geom.dashSep && bi>0) dashSep(doc,gOver,yBase-25,W);

    // band title (small)
    if(b.title){
      text(doc,gOver, geom.left-10, yBase+18, b.title, 12, 700, "start");
    }

    // main tracks across band
    line(doc,gTracks, geom.left-60, yUp, W-60, yUp, geom.trackWidth);
    line(doc,gTracks, geom.left-60, yDown, W-60, yDown, geom.trackWidth);

    // station x positions in this band
    b.stations.forEach((name, i)=>{
      const odpt = nameToOdpt.get(name);
      const x = geom.left + i*geom.dx;

      // tick (very light)
      line(doc,gOver, x, yUp-26, x, yDown+26, 1);

      // station label
      text(doc,gOver, x, yBase+geom.labelYOffset, name, 16, 900, "middle");

      // platform boxes (top/bottom)
      rect(doc,gOver, x-geom.platW/2, yUp-geom.platH/2, geom.platW, geom.platH, 2);
      rect(doc,gOver, x-geom.platW/2, yDown-geom.platH/2, geom.platW, geom.platH, 2);

      stationPos.set(odpt, {x, yUp, yDown, bandId:b.id});
    });

    // add “complex” schematic embellishments per band to match haisenryakuzu feel
    const xL = geom.left-60, xR=W-60;
    const w=geom.trackWidth;

    if(b.complex==="ueno_area"){
      // extra parallel tracks + junction-ish near left
      line(doc,gTracks, xL, yUp-18, xR-240, yUp-18, w);
      line(doc,gTracks, xL, yDown+18, xR-240, yDown+18, w);
      // merging near Ueno left side
      turnout(doc,gTracks, xL+40, yUp-18, yUp, geom.switchLen, w);
      turnout(doc,gTracks, xL+40, yDown+18, yDown, geom.switchLen, w);
      // branch up around Nippori (A)
      const xN = geom.left + 2*geom.dx; // near 日暮里
      turnout(doc,gTracks, xN+60, yUp, yUp-60, geom.switchLen, w);
      line(doc,gTracks, xN+60+geom.switchLen, yUp-60, xN+240, yUp-60, w);
      text(doc,gOver, xN+130, yUp-72, "A", 14, 900, "middle");
    }

    if(b.complex==="kitasenju_area"){
      // add metro line stub above + Sobu junction below-ish
      const x0 = geom.left;
      line(doc,gTracks, xL, yUp-46, xR-120, yUp-46, w);
      turnout(doc,gTracks, x0-40, yUp, yUp-46, geom.switchLen, w);
      // diverging to lower right at Kanamachi side
      const xK = geom.left + 3*geom.dx;
      turnout(doc,gTracks, xK+40, yDown, yDown+50, geom.switchLen, w);
      line(doc,gTracks, xK+40+geom.switchLen, yDown+50, xK+240, yDown+50, w);
      text(doc,gOver, x0-10, yUp-56, "東京メトロ千代田線 北千住方", 11, 700, "start");
      text(doc,gOver, xK+70, yDown+64, "総武本線 新小岩信号場方", 11, 700, "start");
      // crossover near center
      crossoverX(doc,gTracks, x0+120, yUp, yDown, 28, w);
    }

    if(b.complex==="matsudo_yard"){
      // yard fan on left of Matsudo
      const xM = geom.left;
      fanYard(doc,gTracks, xM-70, yDown+26, +1, 6, 10, 90, 2);
      text(doc,gOver, xM-70, yDown+100, "松戸車両センター", 11, 700, "start");
      // branch (Ryutetsu) down from right
      const xB = geom.left + 2*geom.dx;
      turnout(doc,gTracks, xB+60, yDown, yDown+70, geom.switchLen, w);
      line(doc,gTracks, xB+60+geom.switchLen, yDown+70, xB+260, yDown+70, w);
      text(doc,gOver, xB+120, yDown+86, "流鉄流山線 馬橋駅方", 11, 700, "start");
      // crossover at Matsudo station
      crossoverX(doc,gTracks, xM+40, yUp, yDown, 26, w);
    }

    if(b.complex==="abiko_jct"){
      // passing loop-ish at 柏 (somewhere mid)
      const idxKashiwa = b.stations.indexOf("柏");
      if(idxKashiwa>=0){
        const xC = geom.left + idxKashiwa*geom.dx;
        const yLoop = yUp-28;
        line(doc,gTracks, xC-120, yLoop, xC+120, yLoop, w);
        turnout(doc,gTracks, xC-120, yUp, yLoop, geom.switchLen, w);
        turnout(doc,gTracks, xC+120-geom.switchLen, yLoop, yUp, geom.switchLen, w);
      }
      // Abiko junction (Narita line) downward
      const idxAbiko = b.stations.indexOf("我孫子");
      if(idxAbiko>=0){
        const xA = geom.left + idxAbiko*geom.dx;
        turnout(doc,gTracks, xA+30, yDown, yDown+70, geom.switchLen, w);
        line(doc,gTracks, xA+30+geom.switchLen, yDown+70, xA+240, yDown+70, w);
        text(doc,gOver, xA+60, yDown+86, "成田線 東我孫子方", 11, 700, "start");
      }
      // minor crossover near left
      crossoverX(doc,gTracks, geom.left+90, yUp, yDown, 26, w);
    }

    if(b.complex==="toride"){
      // station boxes a bit “bulged” at Toride
      const xT = geom.left;
      // add third short siding at top for feel
      line(doc,gTracks, xT-80, yUp-26, xT+220, yUp-26, w);
      turnout(doc,gTracks, xT-40, yUp, yUp-26, geom.switchLen, w);
      turnout(doc,gTracks, xT+220-geom.switchLen, yUp-26, yUp, geom.switchLen, w);
      // crossover near left
      crossoverX(doc,gTracks, xT+50, yUp, yDown, 26, w);
    }

    if(b.complex==="tsuchiura"){
      // Tsuchiura yard fan downward
      const idxT = b.stations.indexOf("土浦");
      if(idxT>=0){
        const xC = geom.left + idxT*geom.dx;
        fanYard(doc,gTracks, xC-40, yDown+20, +1, 7, 9, 100, 2);
        text(doc,gOver, xC-50, yDown+98, "土浦（留置）", 11, 700, "start");
      }
      // branch to Mito line (toward Tomobe) on left of band
      const xL2 = geom.left-20;
      turnout(doc,gTracks, xL2, yUp, yUp-70, geom.switchLen, w);
      line(doc,gTracks, xL2+geom.switchLen, yUp-70, xL2+260, yUp-70, w);
      text(doc,gOver, xL2+10, yUp-82, "水戸線 友部方", 11, 700, "start");
    }

    if(b.complex==="south"){
      // simple siding near left
      const xH = geom.left + geom.dx; // around 石岡
      const yS = yDown+40;
      turnout(doc,gTracks, xH-80, yDown, yS, geom.switchLen, w);
      line(doc,gTracks, xH-80+geom.switchLen, yS, xH+130, yS, w);
    }
  });

  return {stationPos, width:W, height:H};
}

async function fetchOdpt(url, railwayId){
  const res = await fetch(url, {cache:"no-store"});
  if(!res.ok) throw new Error(`HTTP ${res.status}`);
  const arr = await res.json();
  if(!Array.isArray(arr)) throw new Error("JSONが配列ではありません");
  return arr.filter(t => (t["odpt:railway"]||"") === railwayId);
}
function isInbound(railDirection){
  const rd = String(railDirection||"").split(":").slice(-1)[0];
  return rd === "Inbound";
}

function renderTrains(svg, top, geo, trains){
  const doc = svg.ownerDocument;
  const g = svg.getElementById("trains");
  while(g.firstChild) g.removeChild(g.firstChild);

  const buckets = new Map();
  const pos = geo.stationPos;

  const xOf = (st)=> pos.get(st)?.x ?? null;
  const yUpOf = (st)=> pos.get(st)?.yUp ?? null;
  const yDownOf = (st)=> pos.get(st)?.yDown ?? null;

  for(const t of trains){
    const inbound = isInbound(t["odpt:railDirection"]);
    const cur = t["odpt:currentStation"];
    const from = t["odpt:fromStation"];
    const to = t["odpt:toStation"];

    let x=null, y=null;

    if(cur && pos.has(cur)){
      x = xOf(cur);
      y = inbound ? yUpOf(cur) : yDownOf(cur);
    }
    if((x==null || y==null) && from && to && pos.has(from) && pos.has(to) && (pos.get(from).bandId === pos.get(to).bandId)){
      x = (xOf(from)+xOf(to))/2;
      // use y from "from" band
      y = inbound ? yUpOf(from) : yDownOf(from);
    }
    if((x==null || y==null) && to && pos.has(to)){
      x = xOf(to); y = inbound ? yUpOf(to) : yDownOf(to);
    }
    if((x==null || y==null) && from && pos.has(from)){
      x = xOf(from); y = inbound ? yUpOf(from) : yDownOf(from);
    }
    if(x==null || y==null) continue;

    const key = `${Math.round(x/10)}_${Math.round(y/10)}`;
    if(!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({t,x,y});
  }

  for(const items of buckets.values()){
    items.forEach(({t,x,y}, i)=>{
      const kind = shortType(t["odpt:trainType"]);
      const no = t["odpt:trainNumber"] ? String(t["odpt:trainNumber"]) : "";
      const dmin = delayMin(t["odpt:delay"]);
      const boxW = 92, boxH = 26;

      const gx = x + 52; // slight right shift like sample
      const gy = y + i*30;

      const group = svgEl(doc,"g");
      group.setAttribute("class","trainbox");
      group.setAttribute("transform", `translate(${gx},${gy})`);

      const r = svgEl(doc,"rect");
      r.setAttribute("x", String(-boxW/2));
      r.setAttribute("y", String(-boxH/2));
      r.setAttribute("width", String(boxW));
      r.setAttribute("height", String(boxH));
      r.setAttribute("rx","4");
      r.setAttribute("fill","#fff");
      r.setAttribute("stroke", top.lineColor || "#00b261");
      r.setAttribute("stroke-width","2");
      group.appendChild(r);

      const tKind = svgEl(doc,"text");
      tKind.setAttribute("x", String(-boxW/2 + 8));
      tKind.setAttribute("y", "5");
      tKind.setAttribute("font-size","12");
      tKind.setAttribute("font-weight","900");
      tKind.textContent = kind;
      group.appendChild(tKind);

      if(dmin>0){
        const tDelay = svgEl(doc,"text");
        tDelay.setAttribute("x", String(-boxW/2 + 30));
        tDelay.setAttribute("y", "5");
        tDelay.setAttribute("font-size","11");
        tDelay.setAttribute("font-weight","900");
        tDelay.setAttribute("fill","#b00020");
        tDelay.textContent = `+${dmin}`;
        group.appendChild(tDelay);
      }

      const tNo = svgEl(doc,"text");
      tNo.setAttribute("x", String(boxW/2 - 8));
      tNo.setAttribute("y", "5");
      tNo.setAttribute("font-size","12");
      tNo.setAttribute("font-weight","900");
      tNo.setAttribute("text-anchor","end");
      tNo.textContent = no;
      group.appendChild(tNo);

      g.appendChild(group);
    });
  }
}

async function main(){
  const top = await loadTopology();
  document.getElementById("title").textContent = top.lineName;

  const urlInput = document.getElementById("apiUrl");
  urlInput.value = loadApiUrl(top.apiUrlDefault);
  document.getElementById("saveBtn").addEventListener("click", ()=>{
    saveApiUrl(urlInput.value.trim());
    setStatus("URLを保存しました");
  });

  const svg = document.getElementById("diagram");
  const geo = buildDiagram(top);

  async function tick(){
    try{
      const url = (urlInput.value || loadApiUrl(top.apiUrlDefault)).trim();
      const trains = await fetchOdpt(url, top.railway);
      renderTrains(svg, top, geo, trains);
      setStatus(`配線: コード生成（配線略図風デフォルメ）\n更新 ${new Date().toLocaleTimeString("ja-JP")} / trains=${trains.length}`);
    }catch(e){
      setStatus(`取得/描画失敗: ${e?.message||e}\n※CORSで失敗する場合はGitHub Pages等で開いてください`);
    }
  }

  await tick();
  setInterval(tick, 6000);
}

main().catch(e=>setStatus(`初期化失敗: ${e?.message||e}`));
