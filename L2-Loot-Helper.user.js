// ==UserScript==
// @name         L2 Loot Helper
// @namespace    l2-loot-helper
// @version      0.9.14
// @updateURL    https://raw.githubusercontent.com/dimonnred-maker/l2-loot-helper/main/L2-Loot-Helper.user.js
// @downloadURL  https://raw.githubusercontent.com/dimonnred-maker/l2-loot-helper/main/L2-Loot-Helper.user.js
// @match        https://l2w.io/play/*
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      www.l2-hub.com
// @connect      l2-hub.com
// @connect      raw.githubusercontent.com
// @run-at       document-idle
// @noframes
// ==/UserScript==

(() => {
'use strict';

// =====================================
// НАСТРОЙКИ РЕЙТОВ
// =====================================

const VERSION='0.9.14';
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
function itemLabel(el,item,fallback=''){
    el.textContent=item?.n||fallback;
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

const mobInfoBox=document.createElement('div');
mobInfoBox.style.cssText='display:none;flex-shrink:0;max-height:30%;overflow:auto;padding:3px 0;border-bottom:1px solid #776344';
name.after(mobInfoBox);
function renderMobInfo(){
 mobInfoBox.replaceChildren();
 mobInfoBox.style.display='none';
 if(!features.mobInfo||tab!=='target'||!mob)return;
 const races={Humanoid:'Гуманоид',Undead:'Нежить',Demon:'Демон',Beast:'Зверь',Animal:'Животное',Dragon:'Дракон',Plant:'Растение',Insect:'Насекомое',Construct:'Конструкт',Spirit:'Дух'};
 const line=document.createElement('div');
 line.textContent=mob.r?(races[mob.r]||mob.r):'Раса неизвестна';
 mobInfoBox.append(line);
 const note=document.createElement('div');note.className='lhsmall';note.textContent='Агрессивность и резисты: данные не проверены';mobInfoBox.append(note);
 mobInfoBox.style.display='block';
}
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
let navTimer=null,navNearest=null,navScan=0;
try{navSaved=JSON.parse(localStorage.getItem('lh09-compass')||'{}')||{};}catch{}
let features={search:true,compass:true,mobInfo:true,grades:true};
const gradeMap=new Map(Object.entries({"necklace of devotion chain":"D","enchanted necklace chain":"D","tiger's eye earring stone":"D","elven earring beads":"D","elven ring piece":"D","elven necklace beads":"D","omen beast's eye earring gemstone":"D","mithril ring wire":"D","necklace of darkness gem":"D","moonstone earring wire":"C","aquastone ring wire":"C","aquastone necklace chain":"C","earring of protection gemstone":"C","ring of protection gemstone":"C","necklace of protection gemstone":"C","earring of binding gemstone":"C","ring of ages gemstone":"C","necklace of mermaid teardrop":"C","necklace of binding chain":"C","nassen's earring gemstone":"C","ring of sage gemstone":"B","sage's necklace chain":"B","leather boot lining":"D","bone helmet design":"D","dark stocking fabric":"D","crafted leather gloves lining":"D","scale mail fragment":"D","white tunic pattern":"D","scale gaiters fragment":"D","mithril banded mail material":"D","mithril banded gaiters material":"D","iron boots design":"D","brigandine temper":"D","manticore skin shirt texture":"D","manticore skin gaiters pattern":"D","mithril tunic fabric":"D","mithril stocking design":"D","rip gauntlets pattern":"D","kite shield fragment":"D","boots of power pattern":"D","mithril gloves design":"D","half plate temper":"D","plate gaiters part":"D","salamander skin mail texture":"D","sage's rag lining":"D","karmian stocking design":"C","chain helmet design":"C","square shield fragment":"D","assault boots part":"D","mithril boots design":"C","chain mail shirt material":"C","chain gaiters part":"C","mithril shirt fabric":"C","karmian tunic pattern":"C","ogre power gauntlets part":"D","eldarake temper":"C","metal plate helmet material":"C","plated leather fragment":"C","plated leather gaiters material":"C","dwarven chain mail shirt material":"C","dwarven chain gaiters material":"C","robe of seal fabric":"C","great helmet material":"C","knight's shield fragment":"C","pa'agrian hand design":"C","crimson boot fabric":"C","rind leather armor design":"C","rind leather gaiters material":"C","composite armor temper":"C","tower shield fragment":"C","demon's tunic fabric":"C","demon's stocking pattern":"C","mithril gauntlets design":"C","forgotten boots pattern":"C","shining circlet pattern":"C","theca leather armor pattern":"C","theca leather gaiters pattern":"C","full plate armor temper":"C","drake leather armor texture":"C","divine tunic fabric":"C","divine stocking pattern":"C","mithril helmet design":"C","cap of mana pattern":"C","paradia hood material":"C","hood of solar eclipse texture":"C","hood of summoning texture":"C","elemental hood material":"C","hood of grace texture":"C","phoenix hood material":"C","hood of aid material":"C","flame helm design":"C","helm of avadon design":"C","helmet of pledge pattern":"C","gauntlets of ghost pattern":"C","adamantite boots design":"C","saber blade":"D","assassin knife edge":"D","trident edge":"D","temptation of abyss piece":"D","spinebone sword blade":"D","mace of judgment head":"D","conjuror's staff head":"D","elven bow shaft":"D","dwarven trident edge":"D","two-handed sword edge":"D","spiked club head":"D","shilen knife edge":"D","gastraphetes shaft":"D","tome of blood page":"D","morning star head":"D","goat head staff head":"D","winged spear blade":"D","sword of revolution blade":"D","tarbar head":"D","skull breaker head":"D","heavy bone club head":"D","maingauche edge":"D","bich'hwa edge":"D","strengthened long bow shaft":"D","war pick head":"D","crucifix of blood piece":"D","eye of infinity stone":"D","cursed maingauche edge":"D","blue crystal skull part":"D","demon fangs part":"D","claymore blade":"D","bonebreaker head":"D","atuba hammer head":"D","ghost staff head":"D","staff of life shaft":"D","mithril dagger blade":"D","scallop jamadhr edge":"D","light crossbow shaft":"D","glaive edge":"D","vajra wand frame":"D","atuba mace head":"D","flamberge blade":"C","stormbringer blade":"C","big hammer head":"C","scythe edge":"C","battle axe head":"C","silver axe head":"C","skull graver head":"C","heavy doom hammer head":"C","crystal staff head":"C","stick of faith shaft":"C","heavy doom axe blade":"C","cursed dagger blade":"C","wolverine needle edge":"C","dark elven dagger edge":"C","chakram edge":"C","crystallized ice bow shaft":"C","orcish glaive blade":"C","body slasher blade":"C","shamshir blade":"C","katana blade":"C","bec de corbin blade":"C","spirit sword blade":"C","raid sword blade":"C","cursed staff head":"C","stiletto edge":"C","soulfire dirk blade":"C","crossbow shaft":"C","elven bow of nobility shaft":"C","tears of fairy drop":"C","horn of glory fragment":"C","caliburs edge":"C","delusional blade":"C","tsurugi blade":"C","homunkulus's sword blade":"C","poleaxe blade":"C","sword of limit blade":"C","sword of nightmare blade":"C","sword of whispering death blade":"C","war axe blade":"C","nirvana axe blade":"C","stick of eternity shaft":"C","paradia staff head":"C","inferno staff head":"C","pa'agrian hammer head":"C","sage's staff head":"C","club of nature head":"C","mace of the underworld head":"C","grace dagger edge":"C","dark screamer edge":"C","fisted blade piece":"C","akat longbow shaft":"C","heathen's book page":"C","hex doll fragment":"C","pa'agrian axe blade":"C","scorpion blade":"C","widowmaker head":"C","samurai longsword blade":"C","deadman's staff head":"C","ghoul's staff head":"C","demon's staff head":"C","crystal dagger blade":"C","great pata blade":"C","eminence bow shaft":"C","orcish poleaxe blade":"C","candle of wisdom model":"C","blessed branch splinter":"C","phoenix feather piece":"C","cerberus eye fragment":"C","claws of black dragon piece":"C","three eyed crow's feather piece":"C","ring of binding gemstone":"C","mithril scale gaiters material":"D","brigandine gaiters material":"D","elven mithril tunic pattern":"D","elven mithril stockings pattern":"D","brigandine helmet design":"D","manticore skin boot lining":"D","brigandine boots design":"D","elven mithril boots design":"D","manticore skin gloves lining":"D","brigandine gauntlets pattern":"D","elven mithril gloves design":"D","brigandine shield fragment":"D","plate helmet design":"D","salamander skin boot lining":"D","plate boots design":"D","sage's worn gloves lining":"D","plate shield fragment":"D","tempered mithril gaiters fragment":"C","chain hood pattern":"C","chain boots part":"C","karmian boots fabric":"C","plate leather boot lining":"C","dwarven chain boots part":"C","boots of seal pattern":"C","reinforced mithril gloves design":"C","chain gloves design":"C","karmian gloves fabric":"C","chain shield fragment":"C","plate leather gloves design":"C","dwarven chain shield fragment":"C","rind leather boot lining":"C","dwarven chain gloves design":"C","gloves of seal pattern":"C","rind leather gloves design":"C","demon's boots fabric":"C","demon's gloves fabric":"C","theca leather boots texture":"C","theca leather gloves texture":"C","composite boots part":"C","composite helmet design":"C","divine boots fabric":"C","full plate helmet design":"C","drake leather boots design":"C","full plate boots part":"C","drake leather gloves design":"C","full plate gauntlets part":"C","divine gloves pattern":"C","blessed gloves design":"C","full plate shield fragment":"C","elven long sword blade":"D","dwarven warhammer head":"C","yaksa mace head":"C","adamantite earring gemstone":"B","adamantite ring wire":"B","adamantite necklace chain":"B","earring of black ore piece":"B","ring of black ore gemstone":"B","necklace of black ore beads":"B","composite shield fragment":"C","zubei's breastplate part":"B","zubei's gaiter material":"B","implosion boots part":"B","boots of silence fabric":"B","guardian's boots fabric":"B","paradia boots pattern":"B","elemental boots lining":"B","boots of grace lining":"B","avadon breastplate part":"B","avadon gaiters material":"B","zubei's leather shirt fabric":"B","zubei's leather gaiter texture":"B","avadon leather armor lining":"B","tunic of zubei fabric":"B","stockings of zubei fabric":"B","avadon robe fabric":"B","avadon circlet pattern":"B","avadon gloves part":"B","chain gloves of silence design":"B","guardian's gloves design":"B","gloves of blessing pattern":"B","doom shield fragment":"B","blue wolf breastplate part":"B","boots of blessing design":"B","blue wolf gaiters material":"B","doom plate armor temper":"B","blue wolf leather armor texture":"B","leather armor of doom design":"B","blue wolf tunic fabric":"B","tunic of doom pattern":"B","blue wolf stockings pattern":"B","stockings of doom pattern":"B","blue wolf helmet design":"B","doom helmet pattern":"B","blue wolf boots design":"B","doom gloves part":"B","elemental gloves lining":"B","gloves of grace lining":"B","implosion gauntlet fabric":"B","paradia gloves pattern":"B","blue wolf gloves fabric":"B","zubei's boots design":"B","avadon boots design":"B","doom boots part":"B","zubei's gauntlets part":"B","zubei's shield fragment":"B","zubei's helmet design":"B","pata blade":"B","great sword blade":"B","heavy war axe head":"B","sprite's staff head":"B","keshanberk blade":"B","sword of valhalla blade":"B","kris edge":"B","hell knife edge":"B","arthro nail blade":"B","dark elven longbow shaft":"B","great axe head":"B","sword of damascus blade":"B","lance blade":"B","deadman's glory stone":"B","art of battle axe blade":"B","evil spirit head":"B","demon dagger edge":"B","bellion cestus edge":"B","bow of peril shaft":"B","knuckle duster edge":"C","avadon shield fragment":"B","sealed dark crystal leather armor pattern":"A","sealed tallum leather armor pattern":"A","sealed leather armor of nightmare fabric":"A","sealed majestic leather armor fabric":"A","sealed dark crystal leggings design":"A","sealed tallum tunic texture":"A","sealed dark crystal robe fabric":"A","sealed nightmare robe fabric":"A","sealed majestic robe fabric":"A","sealed tallum stockings fabric":"A","sealed dark crystal shield fragment":"A","sealed shield of nightmare fragment":"A","sealed dark crystal boots lining":"A","sealed tallum boots lining":"A","sealed boots of nightmare lining":"A","sealed majestic boots lining":"A","sealed dark crystal gloves design":"A","sealed tallum gloves design":"A","sealed gauntlets of nightmare design":"A","sealed majestic gauntlets design":"A","sealed dark crystal breastplate pattern":"A","sealed tallum plate armor pattern":"A","sealed armor of nightmare pattern":"A","sealed majestic plate armor pattern":"A","sealed dark crystal gaiters pattern":"A","sealed dark crystal helmet design":"A","sealed tallum helm design":"A","sealed helm of nightmare design":"A","sealed majestic circlet design":"A","dragon slayer edge":"A","berserker blade edge":"C","heavy sword edge":"D","meteor shower head":"A","elysian head":"A","soul bow stave":"A","carnage bow stave":"A","bloody orchid head":"A","soul separator head":"A","dragon grinder edge":"A","blood tornado edge":"A","tallum glaive edge":"A","halberd edge":"A","dasparion's staff edge":"A","branch of the mother tree head":"A","dark legion's edge blade":"A","sword of miracles edge":"A","elemental sword edge":"A","tallum blade edge":"A","sealed phoenix necklace beads":"A","sealed phoenix earring gemstone":"A","sealed phoenix ring gemstone":"A","sealed majestic necklace beads":"A","sealed majestic earring gemstone":"A","sealed majestic ring gemstone":"A","sealed tateossian earring part":"S","sealed tateossian ring gem":"S","sealed tateossian necklace chain":"S","sealed imperial crusader breastplate part":"S","sealed imperial crusader gaiters pattern":"S","sealed imperial crusader gauntlets design":"S","sealed imperial crusader boots design":"S","sealed imperial crusader shield part":"S","sealed imperial crusader helmet pattern":"S","sealed draconic leather armor part":"S","sealed draconic leather gloves fabric":"S","sealed draconic leather boots design":"S","sealed draconic leather helmet pattern":"S","sealed major arcana robe part":"S","sealed major arcana gloves fabric":"S","sealed major arcana boots design":"S","sealed major arcana circlet pattern":"S","forgotten blade edge":"S","basalt battlehammer head":"S","imperial staff head":"S","angel slayer blade":"S","dragon hunter axe blade":"S","saint spear blade":"S","demon splinter blade":"S","heavens divider edge":"S","arcana mace head":"S","draconic bow shaft":"S","steel sword blade":"D","titan sword blade":"D","pa'agrian sword blade":"C","guardian sword blade":"B","infernal master blade":"A","sword of magic fog blade":"D","mysterious sword blade":"C","ecliptic sword blade":"C","blade of the wizard's tear":"B","priest mace head":"D","axe of eclipse head":"C","spell breaker head":"B","bones head of kaim vanul":"B","spiritual eye piece":"A","flaming dragon skull piece":"A","titan hammer piece":"D","karik horn piece":"C","hammer piece of destroyer":"A","ice storm hammer head":"B","star buster head":"B","doom crusher head":"A","sirra's blade edge":"A","sword of ipos blade":"A","barakiel's axe piece":"A","behemoth's tuning fork piece":"A","naga storm piece":"A","tiphon's spear edge":"A","shyeed's bow shaft":"A","sobekk's hurricane edge":"A","themis' tongue piece":"A","cabrio's hand head":"A","daimon crystal fragment":"A"}));
// Alternate client terminology; exact database names take precedence.
const gradeAliases=new Map(Object.entries({"crafted leather gauntlets lining":"D","rip gloves pattern":"D","ogre power gloves part":"D","gloves of ghost pattern":"C","manticore skin gauntlets lining":"D","brigandine gloves pattern":"D","elven mithril gauntlets design":"D","sage's worn gauntlets lining":"D","reinforced mithril gauntlets design":"C","chain gauntlets design":"C","karmian gauntlets fabric":"C","plate leather gauntlets design":"C","dwarven chain gauntlets design":"C","gauntlets of seal pattern":"C","rind leather gauntlets design":"C","demon's gauntlets fabric":"C","theca leather gauntlets texture":"C","drake leather gauntlets design":"C","full plate gloves part":"C","divine gauntlets pattern":"C","blessed gauntlets design":"C","avadon gauntlets part":"B","chain gauntlets of silence design":"B","guardian's gauntlets design":"B","gauntlets of blessing pattern":"B","doom gauntlets part":"B","elemental gauntlets lining":"B","gauntlets of grace lining":"B","paradia gauntlets pattern":"B","blue wolf gauntlets fabric":"B","zubei's gloves part":"B","sealed dark crystal gauntlets design":"A","sealed tallum gauntlets design":"A","sealed gloves of nightmare design":"A","sealed majestic gloves design":"A","sealed imperial crusader gloves design":"S","sealed draconic leather gauntlets fabric":"S","sealed major arcana gauntlets fabric":"S"}));
const gradeColors={D:'#5599FF',C:'#55DD55',B:'#FF5555',A:'#FFD700',S:'#C995FF'};
let gradeDiscovery=null,gradeObserver=null,gradeFrame=0,gradeBadge=null;
function gradeUpdate(){
 gradeFrame=0;if(!gradeBadge)return;
 for(const tip of document.querySelectorAll('.ndom-tooltip:not([hidden])')){
 const texts=[...tip.querySelectorAll('.ndom-text')],title=texts[0];if(!title)continue;
 const gradeName=title.textContent.replace(/\s*\([\d,.\s]+\)\s*$/,'').trim().toLowerCase();
 const grade=gradeMap.get(gradeName)??gradeAliases.get(gradeName),color=gradeColors[grade];
 const tr=tip.getBoundingClientRect();if(!color||!tr.width||!tr.height||getComputedStyle(tip).visibility==='hidden')continue;
 const weight=texts.find(e=>/^(Вес|Weight)\s*:?$/i.test(e.textContent.trim()));
 const ar=(weight||title).getBoundingClientRect();
 let left=weight?Math.max(...texts.map(e=>e.getBoundingClientRect()).filter(r=>Math.abs(r.top-ar.top)<2).map(r=>r.right))+6:tr.right+3;
 if(left+13>innerWidth)left=Math.max(0,tr.left-16);
 if(gradeBadge.textContent!==grade)gradeBadge.textContent=grade;
 for(const [k,v] of Object.entries({color,border:'1px solid '+color,left:left+'px',top:(ar.top+(ar.height-13)/2)+'px',display:'flex'}))if(gradeBadge.style[k]!==v)gradeBadge.style[k]=v;
 return;
 }gradeBadge.style.display='none';
}
function gradeSchedule(){if(gradeBadge&&!gradeFrame)gradeFrame=requestAnimationFrame(gradeUpdate);}
function gradeToggle(on){
 if(!on){gradeDiscovery?.disconnect();gradeDiscovery=null;gradeObserver?.disconnect();gradeObserver=null;cancelAnimationFrame(gradeFrame);gradeFrame=0;gradeBadge?.remove();gradeBadge=null;window.removeEventListener('resize',gradeSchedule);return;}
 if(gradeBadge)return;
 gradeBadge=document.createElement('div');gradeBadge.style.cssText='position:fixed;width:13px;height:13px;box-sizing:border-box;background:#080808;font:bold 10px Tahoma,sans-serif;display:none;align-items:center;justify-content:center;pointer-events:none;z-index:2147483647';document.body.append(gradeBadge);
 const tips=new Set();
 const refresh=()=>{
  const next=new Set(document.querySelectorAll('.ndom-tooltip'));
  if(next.size!==tips.size||[...next].some(t=>!tips.has(t))){
   gradeObserver.disconnect();tips.clear();
   for(const t of next){tips.add(t);gradeObserver.observe(t,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','style','class']});}
  }
  gradeSchedule();
 };
 gradeObserver=new MutationObserver(gradeSchedule);
 gradeDiscovery=new MutationObserver(records=>{
  const relevant=n=>n.nodeType===1&&(n.matches('.ndom-tooltip')||n.querySelector('.ndom-tooltip'));
  if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(relevant)))refresh();
 });
 gradeDiscovery.observe(document.body,{subtree:true,childList:true});
 window.addEventListener('resize',gradeSchedule);refresh();
}


try{const f=JSON.parse(localStorage.getItem('lh097-features')||'{}');for(const k of Object.keys(features))if(typeof f?.[k]==='boolean')features[k]=f[k];}catch{}
navOn=false;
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
function showNav(v){v=!!v&&features.compass;if(!v)saveNav();navOn=v;navBox.style.display=v?'block':'none';navLauncher.style.display=v||!features.compass?'none':'block';navButton.classList.toggle('active',v);if(v){fitNav();loadSpawns();updateNav();if(navTimer===null)navTimer=setInterval(()=>updateNav(false),100);}else{clearInterval(navTimer);navTimer=null;navNearest=null;}saveNav();}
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
function selectNav(m){if(!features.compass)return;navMob=m;showNav(true);}
function navText(el,value){if(el.textContent!==value)el.textContent=value;}
function navStyle(el,key,value){if(el.style[key]!==value)el.style[key]=value;}
function updateNav(force=true){
 if(!navOn)return;
 navText(navName,navMob?.n||'Выбери моба в поиске лута');
 navText(navZone,navMob?zone(navMob):'');
 function unavailable(msg){navNearest=null;navText(navDist,msg);navStyle(navArrow,'visibility','hidden');}
 if(!navMob)return unavailable('Нет цели');
 if(!spawnData)return unavailable(spawnError?'Ошибка базы':'Загрузка…');
 const points=spawnData[navMob.index];
 if(!Array.isArray(points)||points.length<2)return unavailable('Нет координат');
 try{
 const h=unsafeWindow.l2wHud.deps.host,p=h.render.player.position,c=h.render.camera,v=c.getWorldDirection(c.position.clone());
 const now=performance.now();
 if(force||!navNearest||now-navScan>=1000){
 let best=Infinity,nearest=null;
 for(let i=0;i+1<points.length;i+=2){const x=points[i]*50,y=points[i+1]*50,d=Math.hypot(x-p.x,y-p.y);if(d<best){best=d;nearest=[x,y];}}
 if(!nearest)throw Error('coordinates');
 navNearest=nearest;navScan=now;
 navText(navDist,Math.round(best).toLocaleString('ru-RU')+' ед.');
 }
 const dx=navNearest[0]-p.x,dy=navNearest[1]-p.y;
 const visible=Math.hypot(v.x,v.y)>0.00001&&Math.hypot(dx,dy)>0;
 navStyle(navArrow,'visibility',visible?'visible':'hidden');
 if(visible)navStyle(navArrow,'transform','rotate('+((Math.atan2(dy,dx)-Math.atan2(v.y,v.x))*180/Math.PI)+'deg)');
 }catch{unavailable('Нет позиции');}
}
const settingsPanel=document.createElement('div');
settingsPanel.style.cssText='display:none;flex-shrink:0;padding:6px;border:1px solid #776344;border-radius:3px;margin:4px 0;background:#33291e';
const settingsInputs={};
for(const [key,label] of [['search','Включить поиск предметов'],['compass','Включить компас'],['mobInfo','Информация о мобах'],['grades','Отображение грейда частей']]){
 const line=document.createElement('label');line.style.cssText='display:flex;align-items:center;gap:6px;padding:3px 0;cursor:pointer';
 const cb=document.createElement('input');cb.type='checkbox';cb.checked=features[key];settingsInputs[key]=cb;
 line.append(cb,document.createTextNode(label));settingsPanel.append(line);
 cb.onchange=()=>{features[key]=cb.checked;try{localStorage.setItem('lh097-features',JSON.stringify(features));}catch{}applyFeatures();render();};
}
settingsPanel.append(filterBox);
settingsPanel.style.maxHeight='45%';settingsPanel.style.overflowY='auto';
head.after(settingsPanel);
q('#lhsettings').onclick=()=>{const open=settingsPanel.style.display==='none';settingsPanel.style.display=open?'block':'none';q('#lhsettings').classList.toggle('active',open);};
function applyFeatures(){
 gradeToggle(features.grades);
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
    renderMobInfo();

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
// Always start minimized, after restoring the saved window geometry.
setHidden(true);

// Check the official release once per game launch; installation is handled by Tampermonkey.
function checkRelease(){
    const url='https://raw.githubusercontent.com/dimonnred-maker/l2-loot-helper/main/L2-Loot-Helper.user.js';
    request(url+'?check='+Date.now()).then(raw=>{
        const header=raw.match(/^\/\/ ==UserScript==[\s\S]*?^\/\/ ==\/UserScript==/m);
        const remote=header?.[0].match(/^\/\/\s*@version\s+(\d+(?:\.\d+)*)\s*$/m)?.[1];
        if(!remote)return;
        const a=remote.split('.').map(Number),b=VERSION.split('.').map(Number);
        let newer=false;
        for(let i=0;i<Math.max(a.length,b.length);i++){
            const diff=(a[i]||0)-(b[i]||0);
            if(diff){newer=diff>0;break;}
        }
        if(!newer)return;
        const notice=document.createElement('div');
        notice.style.cssText='position:fixed;right:5px;top:195px;z-index:2147483647;background:#33291e;color:#e8d5ad;border:1px solid #a58b58;border-radius:5px;padding:8px;font:12px Arial;max-width:230px';
        const link=document.createElement('a');
        link.href=url+'?install='+Date.now();link.target='_blank';link.rel='noopener noreferrer';
        link.style.color='#e8d5ad';link.textContent='L2 Loot Helper '+remote+' — обновить';
        const close=document.createElement('button');close.type='button';close.textContent='×';close.style.marginLeft='8px';close.onclick=()=>notice.remove();
        notice.append(link,close);
        for(const event of ['pointerdown','pointerup','mousedown','mouseup','click','dblclick','contextmenu','wheel'])notice.addEventListener(event,e=>e.stopPropagation());
        document.body.append(notice);
    }).catch(()=>{});
}
checkRelease();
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
