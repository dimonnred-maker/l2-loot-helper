// ==UserScript==
// @name         L2 Loot Helper
// @namespace    l2-loot-helper
// @version      0.9.7
// @updateURL    https://raw.githubusercontent.com/dimonnred-maker/l2-loot-helper/main/L2-Loot-Helper.user.js
// @downloadURL  https://raw.githubusercontent.com/dimonnred-maker/l2-loot-helper/main/L2-Loot-Helper.user.js
// @match        https://l2w.io/play/*
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      www.l2-hub.com
// @connect      l2-hub.com
// @run-at       document-idle
// @noframes
// ==/UserScript==

(() => {
'use strict';

// =====================================
// НАСТРОЙКИ РЕЙТОВ
// =====================================

const VERSION='0.9.7';
const BASE='https://www.l2-hub.com';

const RATES={
    dropChance:10,
    dropAmount:3,
    spoilChance:15,
    spoilAmount:5,
    adenaChance:1,
    adenaAmount:10,
    raidChance:3,
    raidAmount:3,
    raidAdenaAmount:3,
    sealAmount:5
};

const items=new Map();
const mobs=new Map();
const npcIndex=new Map();
const byMob=new Map();
const byItem=new Map();

let ready=false;
let closed=false;
let loadError=null;
let current=null;
let mob=null;
let mode='drop';
let tab='target';
let searchText='';
let selectedItem=null;
let searchTimer=null;

const request=url=>new Promise((resolve,reject)=>
    GM_xmlhttpRequest({
        method:'GET',
        url,
        anonymous:true,
        timeout:30000,
        onload:r=>r.status===200
            ?resolve(r.responseText)
            :reject(Error('HTTP '+r.status)),
        onerror:()=>reject(Error('Ошибка сети')),
        ontimeout:()=>reject(Error('Тайм-аут'))
    })
);

// =====================================
// ИНТЕРФЕЙС
// =====================================

const p=document.createElement('div');
p.id='lh06';

p.style.cssText=`
    position:fixed;
    right:5px;
    top:150px;
    width:270px;
    height:340px;
    min-width:min(210px,100vw);
    min-height:min(160px,100vh);
    max-width:100vw;
    max-height:100vh;
    z-index:2147483647;
    background:#211c16;
    color:#e8d5ad;
    border:1px solid #a58b58;
    border-radius:5px;
    padding:8px;
    font:12px Arial,sans-serif;
    box-sizing:border-box;
    box-shadow:0 3px 12px #0008;
    display:flex;
    flex-direction:column;
    overflow:hidden;
`;

p.innerHTML=`
<style>
#lh06 button {
    background:#33291e;
    color:#e8d5ad;
    border:1px solid #776344;
    border-radius:3px;
    font:inherit;
    padding:4px;
    cursor:pointer;
}

#lh06 button:hover {
    background:#50402b;
}

#lh06 button.active {
    background:#66502d;
    color:#fff;
}

#lh06 .lhbar {
    display:flex;
    gap:4px;
    margin:5px 0;
    flex-shrink:0;
}

#lh06 .lhbar button {
    flex:1;
    min-width:0;
    overflow-wrap:anywhere;
}

#lh06 .lhrow {
    display:grid;
    grid-template-columns:minmax(0,1fr) auto;
    align-items:start;
    gap:8px;
    padding:5px 2px;
    border-bottom:1px solid #ffffff12;
}

#lh06 .lhrow > div:first-child {
    min-width:0;
    overflow-wrap:anywhere;
}

#lh06 .lhchance {
    white-space:nowrap;
    text-align:right;
    font-variant-numeric:tabular-nums;
}

#lh06 .lhsmall {
    font-size:0.85em;
    color:#a99b80;
    margin-top:3px;
}

#lh06 #lhhead {
    cursor:move;
    touch-action:none;
    display:flex;
    justify-content:space-between;
    align-items:center;
    gap:5px;
    flex-shrink:0;
    user-select:none;
}

#lh06 #lhhead b {
    min-width:0;
    overflow-wrap:anywhere;
}

#lh06 #lhcontrols {
    display:flex;
    gap:4px;
    flex-shrink:0;
}

#lh06 #lhcontrols button {
    min-width:23px;
}

#lh06 #lhcontent {
    display:flex;
    flex-direction:column;
    flex:1;
    min-height:0;
}

#lh06 #lhname {
    color:#ffcc66;
    margin:5px 0;
    overflow-wrap:anywhere;
    flex-shrink:0;
}

#lh06 #lhbody {
    flex:1;
    min-height:0;
    overflow-y:auto;
    overflow-x:hidden;
    line-height:1.4;
    scrollbar-width:thin;
    scrollbar-color:#776344 #211c16;
    overscroll-behavior:contain;
}

#lh06 #lhsearch {
    width:100%;
    box-sizing:border-box;
    background:#33291e;
    color:#fff;
    border:1px solid #776344;
    border-radius:3px;
    padding:6px;
    font:inherit;
    outline:none;
}

#lh06 #lhsearch:focus {
    border-color:#ffcc66;
}

#lh06 .lhitem {
    padding:7px 4px;
    cursor:pointer;
    border-bottom:1px solid #ffffff15;
    overflow-wrap:anywhere;
}

#lh06 .lhitem:hover {
    background:#443623;
}

#lh06 #lhresize {
    position:absolute;
    right:0;
    bottom:0;
    width:18px;
    height:18px;
    cursor:nwse-resize;
    touch-action:none;
    user-select:none;
    background:repeating-linear-gradient(
        135deg,
        transparent 0px,
        transparent 3px,
        #a58b58 3px,
        #a58b58 4px
    );
    clip-path:polygon(100% 0,100% 100%,0 100%);
}

#lh06 #lhfooter {
    height:10px;
    flex-shrink:0;
}
</style>

<div id="lhhead">
    <b>L2 Loot Helper v${VERSION}</b>
    <div id="lhcontrols">
        <button id="lhsettings" title="Настройки">⚙</button>
        <button id="lhclose" title="Закрыть">×</button>
    </div>
</div>

<div id="lhcontent">

    <div class="lhbar">
        <button data-tab="target" class="active">Цель</button>
        <button data-tab="search">Поиск лута</button>
    </div>

    <div id="lhname">Загрузка базы...</div>

    <div id="lhsearchbox" style="display:none">
        <input id="lhsearch"
            placeholder="Название предмета..."
            autocomplete="off"
            spellcheck="false">
    </div>

    <div class="lhbar">
        <button data-mode="drop" class="active">Drop</button>
        <button data-mode="spoil">Spoil</button>
    </div>

    <div id="lhbody"></div>
    <div id="lhfooter"></div>

</div>

<div id="lhresize" title="Изменить размер"></div>
`;

document.body.append(p);

const q=s=>p.querySelector(s);
const body=q('#lhbody');
const name=q('#lhname');
const head=q('#lhhead');
const resize=q('#lhresize');
const input=q('#lhsearch');
const content=q('#lhcontent');

// =====================================
// КАТЕГОРИИ И ЦВЕТА ПРЕДМЕТОВ
// =====================================

const categories={gear:['Экипировка','#82e69b'],parts:['Части экипировки','#91d9ff'],recipe:['Рецепты','#d5a5f5'],enchant:['Заточки','#ff9696'],life:['Life Stones','#999999'],resource:['Ресурсы','#e8d5ad'],adena:['Адена','#ffda65'],other:['Прочее','#e8d5ad']};
let filters=Object.fromEntries(Object.keys(categories).map(k=>[k,true]));
let hideRaid=false, filtersOpen=false;
try {const saved=JSON.parse(localStorage.getItem('lh07-filters')||'null'); if(saved){for(const k of Object.keys(filters))if(typeof saved.filters?.[k]==='boolean')filters[k]=saved.filters[k];hideRaid=saved.hideRaid===true;filtersOpen=saved.open===true;}}catch{}
function category(item){
    const n=item?.n||'', k=String(item?.k||'').toLowerCase(), kind=String(item?.kind||'').toLowerCase();
    if(Number(item?.id)===57)return 'adena';
    if(/\blife[\s-]+stones?\b/i.test(n))return 'life';
    if(k==='recipe'||/^recipe\b/i.test(n))return 'recipe';
    if(/scroll.*enchant|enchant.*scroll/i.test(n))return 'enchant';
    if(['weapon','armor','jewelry','shield','jewel','accessory'].includes(kind))return 'gear';
    if(/\b(edge|blade|shaft|head|lining|pattern|fabric|fragment|piece|stave|part|design|wire|material|stock|haft|mold|gem|beads|chain|link)\b/i.test(n)&&!/^(animal|coarse|crafted|synthetic|durable|steel|leather|metal|braided|mold|gemstone)/i.test(n))return 'parts';
    if(/material|resource/i.test(k)||/^(charcoal|suede|coal|iron ore|animal bone|animal skin|mold |steel|varnish|thread|leather|adamantite nugget)/i.test(n))return 'resource';
    return 'other';
}
const partGrades=new Map();
const gradeColors={D:'#b8b8b8',C:'#80d99b',B:'#79a8ed',A:'#d88be7',S:'#e9bd57','?':'#999999'};
function readGrade(i){
    for(const v of [i?.grade,i?.g,i?.crystalGrade,i?.crystalType]){
        const match=String(v??'').trim().match(/^([DCBAS])(?:[\s_-]*grade)?$/i);
        if(match)return match[1].toUpperCase();
    }
    return '?';
}
function indexPartGrades(){
    const gear=[...items.values()].filter(i=>category(i)==='gear')
        .map(i=>({n:normalize(i.n),g:readGrade(i)}))
        .sort((a,b)=>b.n.length-a.n.length);
    for(const i of items.values()){
        if(category(i)!=='parts')continue;
        const n=normalize(i.n);
        const matches=gear.filter(g=>g.n&&n.startsWith(g.n+' '));
        const longest=matches[0]?.n.length;
        const grades=new Set(matches.filter(g=>g.n.length===longest).map(g=>g.g));
        partGrades.set(Number(i.id),grades.size===1?[...grades][0]:'?');
    }
}
function itemLabel(el,item,fallback=''){
    el.textContent='';
    if(category(item)==='parts'){
        const g=partGrades.get(Number(item.id))||'?';
        const tag=document.createElement('span');
        tag.textContent='['+g+'] ';
        tag.style.cssText='font-weight:bold;color:'+gradeColors[g];
        el.append(tag);
    }
    el.append(document.createTextNode(item?.n||fallback));
}
function zone(m){return m.z||(Number(m.nid)===29020?'Tower of Insolence':'Локация неизвестна');}
function color(item){return categories[category(item)][1];}
function isRaidMob(m){return !!m&&(m.b===true||Number(m.b)===1||[29001,29006,29014,29019,29020,29022,29028,29047,29065,29066,29067,29068].includes(Number(m.nid)));}
function allowedSource(e){return !hideRaid||!isRaidMob(mobs.get(e.mobId));}
function allowedItem(i){return filters[category(i)];}
function saveFilters(){try{localStorage.setItem('lh07-filters',JSON.stringify({filters,hideRaid,open:filtersOpen}));}catch{}}
const filterBox=document.createElement('details');
filterBox.style.cssText='flex-shrink:0;margin:2px 0;';
filterBox.open=filtersOpen;
const summary=document.createElement('summary');
summary.style.cssText='list-style:none;cursor:pointer;box-sizing:border-box;width:100%;background:#33291e;color:#e8d5ad;border:1px solid #776344;border-radius:3px;padding:4px;text-align:center;user-select:none;';
summary.className='lhfiltertoggle';
const filterStyle=document.createElement('style');
filterStyle.textContent='#lh06 .lhfiltertoggle::-webkit-details-marker{display:none} #lh06 .lhfiltertoggle:hover{background:#50402b!important}';
p.append(filterStyle);
function updateFilterLabel(){summary.textContent=(filterBox.open?'▾':'▸')+' Фильтры';}
updateFilterLabel();
filterBox.addEventListener('toggle',updateFilterLabel);
filterBox.append(summary);
const filterPanel=document.createElement('div');filterPanel.style.cssText='max-height: min(120px, 20vh);overflow:auto;padding:3px;';filterBox.append(filterPanel);
const checks=new Map();
function addCheck(label,col,value,change){const l=document.createElement('label');l.style.cssText='display:flex;align-items:center;gap:4px;color:'+col;const c=document.createElement('input');c.type='checkbox';c.checked=value;c.onchange=()=>{change(c.checked);saveFilters();render();};l.append(c,document.createTextNode(label));filterPanel.append(l);return c;}
for(const [k,[label,col]] of Object.entries(categories))checks.set(k,addCheck(label,col,filters[k],v=>{filters[k]=v;selectedItem=null;}));
addCheck('Скрыть рейд-боссов','#e8d5ad',hideRaid,v=>hideRaid=v);
for(const value of [true,false]){const b=document.createElement('button');b.textContent=value?'Выбрать все':'Снять все';b.onclick=()=>{for(const [k,c] of checks){filters[k]=value;c.checked=value;}selectedItem=null;saveFilters();render();};filterPanel.append(b);}
filterBox.addEventListener('toggle',()=>{filtersOpen=filterBox.open;saveFilters();});
body.before(filterBox);

// =====================================
// РАСЧЁТ ШАНСОВ И КОЛИЧЕСТВА
// =====================================

function calculate(entry){
    const item=items.get(entry.itemId);
    const m=mobs.get(entry.mobId);

    const isRaid=isRaidMob(m);
    const isAdena=entry.itemId===57;

    const isSeal=/^(green|blue|red) seal stone$/i
        .test(item?.n||'');

    let chanceRate=RATES.dropChance;
    let amountRate=RATES.dropAmount;

    if(entry.type===1){
        chanceRate=RATES.spoilChance;
        amountRate=RATES.spoilAmount;
    }else if(isAdena){
        chanceRate=RATES.adenaChance;
        amountRate=isRaid
            ?RATES.raidAdenaAmount
            :RATES.adenaAmount;
    }else if(isRaid){
        chanceRate=RATES.raidChance;
        amountRate=RATES.raidAmount;
    }else if(isSeal){
        chanceRate=1;
        amountRate=RATES.sealAmount;
    }

    const epic=/^(antharas|valakas|baium|queen ant|orfen|core|zaken|frintezza|sailren)$/i.test(m?.n||'');
    const bulk=['resource','parts'].includes(category(item));
    if(isSeal)amountRate=RATES.sealAmount;
    const single=epic||(!isAdena&&!isSeal&&!bulk);
    return {
        chance:Math.min(100,entry.chance*chanceRate),
        min:single?1:entry.min*amountRate,
        max:single?1:entry.max*amountRate
    };
}

function percent(n){
    return n.toLocaleString('en-US',{
        useGrouping:false,
        maximumFractionDigits:12
    })+'%';
}

function number(n){
    return n.toLocaleString('ru-RU');
}

function amount(min,max){
    return min===max
        ?number(min)+' шт.'
        :number(min)+'–'+number(max)+' шт.';
}

function message(text){
    body.textContent=text;
}

function small(text){
    const el=document.createElement('div');
    el.className='lhsmall';
    el.textContent=text;
    return el;
}

// =====================================
// СТРОКА РЕЗУЛЬТАТА
// =====================================

function makeRow(title,subtitle,chance,qty,col){
    const row=document.createElement('div');
    row.className='lhrow';

    const left=document.createElement('div');
    const right=document.createElement('div');

    const text=document.createElement('div');
    text.textContent=title;
    text.style.color=col||'#e8d5ad';

    left.append(text);

    if(subtitle)
        left.append(small(subtitle));

    right.className='lhchance';

    const chanceText=document.createElement('div');
    chanceText.textContent=percent(chance);

    if(chance===100)
        chanceText.style.color='#82e69b';

    right.append(chanceText);
    right.append(small(qty));

    row.append(left,right);

    return row;
}

// =====================================
// ДРОП И СПОЙЛ ТЕКУЩЕЙ ЦЕЛИ
// =====================================

function renderTarget(){
    if(!mob){
        name.textContent=current
            ?'NPC ID '+current
            :'Цель не выбрана';

        message(current
            ?'Монстр отсутствует в базе или NPC ID неоднозначен.'
            :'Выбери монстра в игре.');

        return;
    }

    name.textContent=
        `${mob.n} · Lv ${mob.l} · ID ${mob.nid} · ${zone(mob)}`;

    const type=mode==='spoil'?1:0;

    const entries=(byMob.get(mob.index)||[])
        .filter(e=>e.type===type&&allowedItem(items.get(e.itemId)));

    if(!entries.length){
        message('Нет предметов с текущими фильтрами');
        return;
    }

    entries.sort((a,b)=>
        calculate(b).chance-calculate(a).chance
    );

    for(const entry of entries){
        const item=items.get(entry.itemId);
        const c=calculate(entry);

        const row=makeRow(
            item?.n||'Item ID '+entry.itemId,
            '',
            c.chance,
            amount(c.min,c.max),
            color(item)
        );

        itemLabel(row.firstElementChild.firstElementChild,item,'Item ID '+entry.itemId);
        body.append(row);
    }
}

// =====================================
// ПОИСК ПРЕДМЕТОВ
// =====================================

function normalize(s){
    return String(s||'')
        .toLowerCase()
        .replace(/[^a-zа-яё0-9]+/gi,' ')
        .trim();
}

function renderSearch(){
    name.textContent='Поиск по предмету';

    if(selectedItem!==null){
        renderSources();
        return;
    }

    const query=normalize(searchText);

    if(query.length<2){
        message('Введи минимум 2 символа названия предмета.');
        return;
    }

    const words=query.split(/\s+/);
    const found=[];

    for(const item of items.values()){
        const n=normalize(item.n);

        if(words.every(w=>n.includes(w))
            &&allowedItem(item)
            &&(byItem.get(Number(item.id))||[]).some(allowedSource)){
            found.push(item);
        }
    }

    found.sort((a,b)=>{
        const an=normalize(a.n);
        const bn=normalize(b.n);

        const score=n=>n===query
            ?0
            :n.startsWith(query)?1:2;

        return score(an)-score(bn)
            ||a.n.localeCompare(b.n);
    });

    if(!found.length){
        message('Предметы не найдены.');
        return;
    }

    body.append(small(
        'Найдено предметов: '+found.length
    ));

    for(const item of found.slice(0,100)){
        const row=document.createElement('div');
        row.className='lhitem';

        const title=document.createElement('div');
        itemLabel(title,item);
        title.style.color=color(item);

        const sources=(byItem.get(Number(item.id))||[]).filter(allowedSource);

        const dropCount=new Set(
            sources.filter(e=>e.type===0)
                .map(e=>e.mobId)
        ).size;

        const spoilCount=new Set(
            sources.filter(e=>e.type===1)
                .map(e=>e.mobId)
        ).size;

        row.append(title);

        row.append(small(
            `Drop: ${dropCount} · Spoil: ${spoilCount}`
        ));

        row.onclick=()=>{
            selectedItem=Number(item.id);
            render();
        };

        body.append(row);
    }

    if(found.length>100)
        body.append(small(
            'Показаны первые 100. Уточни название.'
        ));
}

// =====================================
// МОНСТРЫ, С КОТОРЫХ ПАДАЕТ ПРЕДМЕТ
// =====================================

let spawnData=null, spawnPending=null, spawnError=false, navMob=null, navOn=false;
let navSaved={};
try{navSaved=JSON.parse(localStorage.getItem('lh09-compass')||'{}')||{};}catch{}
let features={search:true,compass:true};
try{const f=JSON.parse(localStorage.getItem('lh097-features')||'{}');for(const k of Object.keys(features))if(typeof f?.[k]==='boolean')features[k]=f[k];}catch{}
navOn=navSaved.on===true&&features.compass;
const navButton=document.createElement('button');
navButton.textContent='Компас';
q('[data-tab="search"]').after(navButton);
const navBox=document.createElement('div');
navBox.style.cssText='position:fixed;top:270px;right:20px;z-index:2147483647;background:#211c16;color:#e8d5ad;border:1px solid #a58b58;border-radius:5px;padding:6px;width:145px;min-width:125px;min-height:75px;font:11px Arial;resize:both;overflow:auto;box-sizing:border-box;display:none';
navBox.innerHTML='<div style="display:flex;justify-content:space-between;cursor:move;touch-action:none;user-select:none"><b>Компас</b><button type="button" style="cursor:pointer;background:transparent;color:inherit;border:0">×</button></div><div style="display:flex;align-items:center;gap:6px"><div style="font-size:36px;line-height:42px;width:42px;text-align:center;color:#82e69b;flex-shrink:0">↑</div><div style="overflow-wrap:anywhere"><b style="color:#82e69b"></b><div></div></div></div><div style="color:#a99b80;overflow-wrap:anywhere"></div>';
document.body.append(navBox);
const navLauncher=document.createElement('button');
navLauncher.textContent='➤';
navLauncher.title='Открыть компас';
navLauncher.style.cssText='position:fixed;right:5px;top:185px;z-index:2147483647;background:#33291e;color:#82e69b;border:1px solid #a58b58;border-radius:5px;padding:8px;font:bold 12px Arial;cursor:pointer;display:none';
document.body.append(navLauncher);
navLauncher.onclick=()=>showNav(true);
for(const ev of ['pointerdown','pointerup','mousedown','mouseup','click','dblclick','wheel','contextmenu'])navLauncher.addEventListener(ev,e=>e.stopPropagation());
const navHead=navBox.children[0],navArrow=navBox.children[1].children[0],navDist=navBox.children[1].children[1].children[0],navZone=navBox.children[1].children[1].children[1],navName=navBox.children[2];
for(const k of ['left','top','width','height'])if(Number.isFinite(navSaved[k]))navBox.style[k]=navSaved[k]+'px';
if(Number.isFinite(navSaved.left))navBox.style.right='auto';
function saveNav(){try{const r=navBox.getBoundingClientRect();if(navOn&&r.width){navSaved.left=r.left;navSaved.top=r.top;navSaved.width=r.width;navSaved.height=r.height;}navSaved.on=navOn;navSaved.mob=navMob?.index??navSaved.mob;localStorage.setItem('lh09-compass',JSON.stringify(navSaved));}catch{}}
function fitNav(){if(!navOn)return;const r=navBox.getBoundingClientRect();navBox.style.right='auto';navBox.style.left=Math.max(0,Math.min(innerWidth-r.width,r.left))+'px';navBox.style.top=Math.max(0,Math.min(innerHeight-r.height,r.top))+'px';}
function showNav(v){v=!!v&&features.compass;if(!v)saveNav();navOn=v;navBox.style.display=v?'block':'none';navLauncher.style.display=v||!features.compass?'none':'block';navButton.classList.toggle('active',v);if(v){fitNav();loadSpawns();updateNav();}saveNav();}
navButton.onclick=()=>showNav(!navOn);
navHead.querySelector('button').onclick=()=>showNav(false);
let navDrag=null;
navHead.onpointerdown=e=>{if(e.target.closest('button')||e.button!==0)return;e.preventDefault();const r=navBox.getBoundingClientRect();navDrag=[e.clientX-r.left,e.clientY-r.top];navHead.setPointerCapture(e.pointerId);};
navHead.onpointermove=e=>{if(!navDrag)return;navBox.style.right='auto';navBox.style.left=Math.max(0,Math.min(innerWidth-navBox.offsetWidth,e.clientX-navDrag[0]))+'px';navBox.style.top=Math.max(0,Math.min(innerHeight-navBox.offsetHeight,e.clientY-navDrag[1]))+'px';};
navHead.onpointerup=navHead.onpointercancel=navHead.onlostpointercapture=()=>{navDrag=null;saveNav();};
for(const ev of ['pointerdown','pointerup','pointermove','mousedown','mouseup','click','dblclick','wheel','contextmenu'])navBox.addEventListener(ev,e=>e.stopPropagation());
new ResizeObserver(()=>{if(navOn)saveNav();}).observe(navBox);
window.addEventListener('resize',fitNav);
function loadSpawns(){
 if(!features.compass)return;
 if(spawnData||spawnPending)return;
 spawnError=false;
 spawnPending=request(BASE+'/data/spawns.json').then(raw=>{spawnData=JSON.parse(raw);}).catch(()=>{spawnError=true;}).finally(()=>{spawnPending=null;if(tab==='search'&&selectedItem!==null)render();updateNav();});
}
function selectNav(m){if(!features.compass)return;navMob=m;showNav(true);updateNav();saveNav();}
function updateNav(){
 if(!navOn)return;
 navName.textContent=navMob?.n||'Выбери моба в поиске лута';
 navZone.textContent=navMob?zone(navMob):'';
 navArrow.style.visibility='hidden';
 if(!navMob){navDist.textContent='Нет цели';return;}
 if(!spawnData){navDist.textContent=spawnError?'Ошибка базы':'Загрузка…';return;}
 const points=spawnData[navMob.index];
 if(!Array.isArray(points)||points.length<2){navDist.textContent='Нет координат';return;}
 try{
 const h=unsafeWindow.l2wHud.deps.host,p=h.render.player.position,c=h.render.camera,v=c.getWorldDirection(c.position.clone());
 let best=Infinity,dx=0,dy=0;
 for(let i=0;i+1<points.length;i+=2){const x=points[i]*50-p.x,y=points[i+1]*50-p.y,d=Math.hypot(x,y);if(d<best){best=d;dx=x;dy=y;}}
 if(!Number.isFinite(best))throw Error('coordinates');
 navDist.textContent=Math.round(best).toLocaleString('ru-RU')+' ед.';
 if(Math.hypot(v.x,v.y)>0.00001&&best>0){navArrow.style.visibility='visible';navArrow.style.transform='rotate('+((Math.atan2(dy,dx)-Math.atan2(v.y,v.x))*180/Math.PI)+'deg)';}
 }catch{navDist.textContent='Нет позиции';}
}
setInterval(updateNav,100);
const settingsPanel=document.createElement('div');
settingsPanel.style.cssText='display:none;flex-shrink:0;padding:6px;border:1px solid #776344;border-radius:3px;margin:4px 0;background:#33291e';
const settingsInputs={};
for(const [key,label] of [['search','Включить поиск предметов'],['compass','Включить компас']]){
 const line=document.createElement('label');line.style.cssText='display:flex;align-items:center;gap:6px;padding:3px 0;cursor:pointer';
 const cb=document.createElement('input');cb.type='checkbox';cb.checked=features[key];settingsInputs[key]=cb;
 line.append(cb,document.createTextNode(label));settingsPanel.append(line);
 cb.onchange=()=>{features[key]=cb.checked;try{localStorage.setItem('lh097-features',JSON.stringify(features));}catch{}applyFeatures();render();};
}
head.after(settingsPanel);
q('#lhsettings').onclick=()=>{const open=settingsPanel.style.display==='none';settingsPanel.style.display=open?'block':'none';q('#lhsettings').classList.toggle('active',open);};
function applyFeatures(){
 q('[data-tab="search"]').style.display=features.search?'':'none';
 navButton.style.display=features.compass?'':'none';
 if(!features.search&&tab==='search'){tab='target';clearTimeout(searchTimer);p.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));}
 if(!features.compass)showNav(false);
 else if(!navOn)navLauncher.style.display='block';
}
applyFeatures();
function renderSources(){
    const item=items.get(selectedItem);

    if(!item){
        selectedItem=null;
        renderSearch();
        return;
    }

    itemLabel(name,item);
    name.style.color=color(item);
    if(features.compass&&!spawnData&&!spawnError)loadSpawns();

    const back=document.createElement('button');
    back.textContent='← К списку предметов';
    back.style.cssText='width:100%;margin-bottom:6px';

    back.onclick=()=>{
        selectedItem=null;
        render();
    };

    body.append(back);

    const type=mode==='spoil'?1:0;

    const entries=(byItem.get(selectedItem)||[])
        .filter(e=>e.type===type&&mobs.has(e.mobId)&&allowedSource(e));

    entries.sort((a,b)=>
        calculate(b).chance-calculate(a).chance
        ||b.chance-a.chance
    );

    body.append(small(
        'Найдено записей: '+entries.length
    ));

    if(!entries.length){
        body.append(small(
            mode==='spoil'
                ?'Нет источников спойла с текущими фильтрами.'
                :'Нет источников дропа с текущими фильтрами.'
        ));
        return;
    }

    for(const entry of entries){
        const m=mobs.get(entry.mobId);
        const c=calculate(entry);

        const row=makeRow(
            m.n,
            `Lv ${m.l} · ID ${m.nid} · ${zone(m)}`,
            c.chance,
            amount(c.min,c.max),
            '#e8d5ad'
        );
        const go=document.createElement('button');
        go.textContent='➤ Найти';
        go.style.marginTop='4px';
        go.disabled=!Array.isArray(spawnData?.[m.index])||spawnData[m.index].length<2;
        go.title=go.disabled?'Координаты отсутствуют или загружаются':'Ближайшая точка спавна';
        go.onclick=()=>selectNav(m);
        if(features.compass)row.firstElementChild.append(go);
        body.append(row);
    }
}

// =====================================
// ОБНОВЛЕНИЕ ИНТЕРФЕЙСА
// =====================================

function render(){
    if(closed)return;

    body.replaceChildren();

    name.style.color='#ffcc66';

    q('#lhsearchbox').style.display=
        tab==='search'?'block':'none';

    if(loadError){
        name.textContent='Ошибка загрузки базы';
        message(loadError);
        return;
    }

    if(!ready){
        name.textContent='Загрузка базы...';
        message('Загружаются данные L2Hub.');
        return;
    }

    if(tab==='search')
        renderSearch();
    else
        renderTarget();
}

input.addEventListener('input',()=>{
    searchText=input.value;
    selectedItem=null;

    clearTimeout(searchTimer);

    searchTimer=setTimeout(()=>{
        if(tab==='search')render();
    },180);
});

input.addEventListener('keydown',e=>{
    e.stopPropagation();

    if(e.key==='Enter'){
        e.preventDefault();
        clearTimeout(searchTimer);
        render();
    }
});

input.addEventListener('keyup',e=>
    e.stopPropagation()
);

p.querySelectorAll('[data-tab]').forEach(b=>{
    b.onclick=()=>{
        if(b.dataset.tab==='search'&&!features.search)return;
        tab=b.dataset.tab;

        p.querySelectorAll('[data-tab]').forEach(x=>
            x.classList.toggle('active',x===b)
        );

        render();
    };
});

p.querySelectorAll('[data-mode]').forEach(b=>{
    b.onclick=()=>{
        mode=b.dataset.mode;

        p.querySelectorAll('[data-mode]').forEach(x=>
            x.classList.toggle('active',x===b)
        );

        render();
    };
});

// =====================================
// ОПРЕДЕЛЕНИЕ ТЕКУЩЕГО МОНСТРА
// =====================================

function tick(){
    if(!ready)return;

    try{
        const h=unsafeWindow.l2wHud?.deps?.host;

        if(!h?.render?.player)return;

        const objects=[...h.network.objects()];

        const me=objects.find(
            o=>o.actor===h.render.player
        );

        const target=me?.selectedId
            ?objects.find(o=>o.objectId===me.selectedId)
            :null;

        const id=Number(target?.npcId)||0;

        if(id===current)return;

        current=id;
        mob=null;

        if(id){
            const matches=npcIndex.get(id)||[];

            if(matches.length===1)
                mob=matches[0];
        }

        if(tab==='target')
            render();

    }catch(e){
        if(tab==='target'&&!closed)
            message('Клиент пока недоступен: '+e.message);
    }
}

// =====================================
// СОХРАНЕНИЕ ОКНА
// =====================================

function saveWindow(){
    if(closed)return;
    try{
        const r=p.getBoundingClientRect();

        localStorage.setItem(
            'lh06-window',
            JSON.stringify({
                left:r.left,
                top:r.top,
                width:r.width,
                height:r.height
            })
        );
    }catch{}
}

function fitWindow(){
    const r=p.getBoundingClientRect();

    const width=Math.min(r.width,innerWidth);
    const height=Math.min(r.height,innerHeight);

    p.style.width=width+'px';

    p.style.height=height+'px';

    p.style.right='auto';

    p.style.left=Math.max(
        0,Math.min(innerWidth-width,r.left)
    )+'px';

    p.style.top=Math.max(
        0,Math.min(innerHeight-height,r.top)
    )+'px';
}

function updateFont(){
    const width=p.getBoundingClientRect().width;

    const size=Math.max(
        11,
        Math.min(18,11+(width-230)/40)
    );

    p.style.fontSize=size.toFixed(1)+'px';
}

// =====================================
function restoreWindow(){
    try{
        const s=JSON.parse(
            localStorage.getItem('lh06-window')
            ||localStorage.getItem('lh05-window')
            ||'null'
        );

        if(s){
            p.style.right='auto';

            if(Number.isFinite(s.width))
                p.style.width=s.width+'px';

            if(Number.isFinite(s.height)){
                p.style.height=s.height+'px';
            }

            if(Number.isFinite(s.left))
                p.style.left=s.left+'px';

            if(Number.isFinite(s.top))
                p.style.top=s.top+'px';

            fitWindow();


        }else{
            fitWindow();
        }

    }catch{
        fitWindow();
    }
}

const observer=new ResizeObserver(updateFont);
observer.observe(p);

// =====================================
// ПЕРЕМЕЩЕНИЕ ОКНА
// =====================================

let drag=null;

head.addEventListener('pointerdown',e=>{
    if(e.target.closest('button'))return;
    if(e.button!==0)return;

    e.preventDefault();
    e.stopPropagation();

    const r=p.getBoundingClientRect();

    drag={
        x:e.clientX-r.left,
        y:e.clientY-r.top
    };

    head.setPointerCapture(e.pointerId);
});

head.addEventListener('pointermove',e=>{
    if(!drag)return;

    e.preventDefault();
    e.stopPropagation();

    p.style.right='auto';

    p.style.left=Math.max(
        0,
        Math.min(
            innerWidth-p.offsetWidth,
            e.clientX-drag.x
        )
    )+'px';

    p.style.top=Math.max(
        0,
        Math.min(
            innerHeight-p.offsetHeight,
            e.clientY-drag.y
        )
    )+'px';
});

function finishDrag(){
    if(!drag)return;
    drag=null;
    saveWindow();
}

head.addEventListener('pointerup',finishDrag);
head.addEventListener('pointercancel',finishDrag);
head.addEventListener('lostpointercapture',finishDrag);

// =====================================
// ИЗМЕНЕНИЕ РАЗМЕРОВ
// =====================================

let resizing=null;

resize.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;

    e.preventDefault();
    e.stopPropagation();

    const r=p.getBoundingClientRect();

    p.style.right='auto';
    p.style.left=r.left+'px';
    p.style.top=r.top+'px';

    resizing={
        x:e.clientX,
        y:e.clientY,
        width:r.width,
        height:r.height,
        left:r.left,
        top:r.top
    };

    resize.setPointerCapture(e.pointerId);
});

resize.addEventListener('pointermove',e=>{
    if(!resizing)return;

    e.preventDefault();
    e.stopPropagation();

    const width=Math.min(
        innerWidth-resizing.left,
        Math.max(
            210,
            resizing.width+e.clientX-resizing.x
        )
    );

    const height=Math.min(
        innerHeight-resizing.top,
        Math.max(
            160,
            resizing.height+e.clientY-resizing.y
        )
    );

    p.style.width=width+'px';
    p.style.height=height+'px';

    updateFont();
});

function finishResize(){
    if(!resizing)return;

    resizing=null;

    fitWindow();


    saveWindow();
}

resize.addEventListener('pointerup',finishResize);
resize.addEventListener('pointercancel',finishResize);
resize.addEventListener('lostpointercapture',finishResize);

// =====================================
// ИЗОЛЯЦИЯ СОБЫТИЙ ОТ ИГРЫ
// =====================================

[
    'pointerdown',
    'pointerup',
    'click',
    'dblclick',
    'contextmenu',
    'wheel',
    'mousedown',
    'mouseup'
].forEach(event=>{
    p.addEventListener(event,e=>e.stopPropagation());
});

function onViewportResize(){
    if(closed)return;
    fitWindow();
    updateFont();
    saveWindow();
}

window.addEventListener('resize',onViewportResize);

restoreWindow();
updateFont();

setInterval(tick,500);

const launcher=document.createElement('button');
launcher.id='lh08-launcher';
launcher.type='button';
launcher.textContent='LH';
launcher.title='Открыть L2 Loot Helper (Alt+Shift+L)';
launcher.style.cssText='position:fixed;right:5px;top:150px;z-index:2147483647;background:#33291e;color:#e8d5ad;border:1px solid #a58b58;border-radius:5px;padding:8px;font:bold 12px Arial;cursor:pointer;display:none;';
document.body.append(launcher);
for(const event of ['pointerdown','pointerup','mousedown','mouseup','click','dblclick','contextmenu','wheel']){
    launcher.addEventListener(event,e=>e.stopPropagation());
}
function setHidden(value){
    if(value===closed)return;
    if(value){
        saveWindow();
        if(p.contains(document.activeElement))document.activeElement.blur();
        closed=true;
        p.style.display='none';
        launcher.style.display='block';
    }else{
        closed=false;
        launcher.style.display='none';
        p.style.display='flex';
        fitWindow();
        updateFont();
        tick();
        render();
        saveWindow();
    }
}
q('#lhclose').title='Скрыть (Alt+Shift+L)';
q('#lhclose').onclick=()=>setHidden(true);
launcher.onclick=()=>setHidden(false);
window.addEventListener('keydown',e=>{
    if(e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&e.code==='KeyL'){
        e.preventDefault();
        e.stopImmediatePropagation();
        if(!e.repeat)setHidden(!closed);
    }
},true);

// =====================================
// ЗАГРУЗКА И ИНДЕКСАЦИЯ БАЗЫ L2HUB
// =====================================

(async()=>{
    try{
        name.textContent='Загрузка базы L2Hub...';

        const [rawMobs,rawItems,rawDrops]=
            await Promise.all([
                request(BASE+'/data/mobs.json'),
                request(BASE+'/data/items.json'),
                request(BASE+'/data/drops.json')
            ]);

        const mobData=JSON.parse(rawMobs);
        const itemData=JSON.parse(rawItems);
        const dropData=JSON.parse(rawDrops);

        for(const item of Object.values(itemData)){
            if(!item?.n||item.id==null)continue;

            items.set(Number(item.id),item);
        }

        for(const [index,m] of Object.entries(mobData)){
            if(!m?.n||!m.nid)continue;

            const id=Number(index);
            const npcId=Number(m.nid);

            const entry={...m,index:id};

            mobs.set(id,entry);

            if(!npcIndex.has(npcId))
                npcIndex.set(npcId,[]);

            npcIndex.get(npcId).push(entry);
        }

        let count=0;

        for(const d of dropData){
            if(!Array.isArray(d)||d.length<6)
                continue;

            const entry={
                itemId:Number(d[0]),
                mobId:Number(d[1]),
                type:Number(d[2]),
                chance:Number(d[3]),
                min:Number(d[4]),
                max:Number(d[5])
            };

            if(!Object.values(entry).every(Number.isFinite))
                continue;

            if(entry.type!==0&&entry.type!==1)
                continue;

            if(!mobs.has(entry.mobId))
                continue;

            if(!byMob.has(entry.mobId))
                byMob.set(entry.mobId,[]);

            if(!byItem.has(entry.itemId))
                byItem.set(entry.itemId,[]);

            byMob.get(entry.mobId).push(entry);
            byItem.get(entry.itemId).push(entry);

            count++;
        }

        if(!items.size||!mobs.size||!count)
            throw Error('База пуста или изменилась её структура');

        indexPartGrades();
        ready=true;
        navMob=mobs.get(navSaved.mob)||null;
        showNav(navOn);

        console.log('[L2 Loot Helper v'+VERSION+']',{
            items:items.size,
            mobs:mobs.size,
            drops:count
        });

        render();
        tick();

    }catch(e){
        loadError=e.message;
        render();

        console.error('[L2 Loot Helper]',e);
    }
})();

})();
