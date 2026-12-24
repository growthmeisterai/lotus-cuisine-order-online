'use strict';
const config = {name:'Lotus Cuisine of India', menuUrl:'/api/menu', orderUrl:'https://lotuscuisineofindia.toast.site/order'};
const $ = s => document.querySelector(s);
const money = n => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
let menus=[],selected=0;
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function price(i){const p=i.prices.filter(n=>typeof n==='number'&&Number.isFinite(n));return p.length ? (p.length>1?'From ':'')+money(Math.min(...p)):'See options on Toast';}
function image(url,cls){if(!url||!url.startsWith('https://'))return null;const n=el('img',cls);n.src=url;n.alt='';n.loading='lazy';n.addEventListener('error',()=>n.remove(),{once:true});return n;}
function showItem(i){const box=$('#item-details');box.replaceChildren();const img=image(i.image,'detail-image');if(img)box.append(img);box.append(el('span','eyebrow','FROM THE LOTUS KITCHEN'),el('h2','',i.name),el('p','description',i.description),el('p','price',price(i)),el('p','notice',i.outOfStock?'This item was unavailable when the menu was imported. Check Toast for current availability.':'This is a menu preview. Item options, current availability, final prices and payment are handled on Toast. Selections do not transfer from this page.'));const link=el('a','button','Order on Toast ↗');link.href=config.orderUrl;link.target='_blank';link.rel='noopener';box.append(link);$('#item-dialog').showModal();}
function render(){const q=$('#search').value.trim().toLowerCase(),results=$('#results'),categories=$('#categories');results.replaceChildren();categories.replaceChildren();let count=0;for(const [idx,g] of menus[selected].groups.entries()){const items=g.items.filter(i=>(i.name+' '+i.description).toLowerCase().includes(q));if(!items.length)continue;count+=items.length;const id='group-'+idx;const link=el('a','',g.name);link.href='#'+id;categories.append(link);const group=el('section','group');group.id=id;const heading=el('div','group-header');heading.append(el('h3','',g.name),el('span','',String(items.length).padStart(2,'0')));group.append(heading);const cards=el('div','cards');for(const i of items){const card=el('button','item');card.type='button';card.setAttribute('aria-label','View '+i.name);const copy=el('div','item-copy');copy.append(el('h4','',i.name),el('p','',i.description),el('span','price',i.outOfStock?'Currently unavailable':price(i)));card.append(copy);const img=image(i.image);card.append(img||el('span','no-image','↗'));card.addEventListener('click',()=>showItem(i));cards.append(card);}group.append(cards);results.append(group);}if(!count)results.append(el('p','empty','No items found. Try another search or menu.'));results.setAttribute('aria-busy','false');}
function tabs(){const list=$('#menu-tabs');list.replaceChildren();menus.forEach((m,idx)=>{const b=el('button','',m.name);b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-selected',String(idx===selected));b.addEventListener('click',()=>{selected=idx;tabs();render();});b.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();selected=e.key==='Home'?0:e.key==='End'?menus.length-1:(idx+(e.key==='ArrowRight'?1:-1)+menus.length)%menus.length;tabs();render();list.children[selected].focus();});list.append(b);});}
$('#close-dialog').addEventListener('click',()=>$('#item-dialog').close());$('#item-dialog').addEventListener('click',e=>{if(e.target===$('#item-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});$('#search').addEventListener('input',()=>{if(menus.length)render();});
async function readMenu(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(28000) });
  if (!response.ok) throw new Error('Menu unavailable');
  const data = await response.json();
  if (!Array.isArray(data.menus) || !data.menus.some(m => m.groups?.length)) throw new Error('No menus');
  return data;
}
async function loadMenu() {
  let data, live = false;
  try { data = await readMenu(config.menuUrl); live = data.mode === 'toast-api'; }
  catch { data = await readMenu('menu.json'); }
  menus = data.menus.filter(m => m.groups.length && !['tiffin', 'catering'].includes(m.name.trim().toLowerCase()));
  const date = new Date(data.fetchedAt).toLocaleString('en-US', { month:'short', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit' });
  $('#source-note').textContent = live
    ? 'Synced from Toast · '+date+' · Availability, options and final prices confirmed on Toast.'
    : 'Live sync unavailable · Showing saved menu from '+date+' · Check Toast for current prices and availability.';
  $('#source-note').dataset.mode = live ? 'live' : 'snapshot';
  tabs(); render();
}
loadMenu().catch(() => {
  $('#results').replaceChildren(el('p','empty','The menu could not be loaded. Please use Order on Toast to view the current menu.'));
  $('#results').setAttribute('aria-busy','false');
  $('#source-note').textContent = 'Menu temporarily unavailable.';
});
