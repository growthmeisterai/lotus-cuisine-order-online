'use strict';
const config = {name:'Lotus Cuisine of India', menuUrl:'/api/menu', orderUrl:'https://lotuscuisineofindia.toast.site/order'};
const $ = s => document.querySelector(s);
const Core = window.LotusCart;
const money = n => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const cash = cents => money(cents/100);
const storageKey = 'lotus-cuisine-cart-v1';
let menus=[],selected=0,menuData={},itemMap=new Map(),cart=[],storageAvailable=true;
try { cart=Core.restore(JSON.parse(localStorage.getItem(storageKey))); } catch { storageAvailable=false; }
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function button(text,cls,action){const b=el('button',cls,text);b.type='button';b.addEventListener('click',action);return b;}
let announcementTimer;
function announce(text){clearTimeout(announcementTimer);$('#cart-announcement').textContent=text;announcementTimer=setTimeout(()=>{$('#cart-announcement').textContent='';},4000);}
function price(i){const p=i.prices.filter(n=>typeof n==='number'&&Number.isFinite(n));return p.length ? (p.length>1?'From ':'')+money(Math.min(...p)):'Price to confirm';}
function image(url,cls){if(!url||!url.startsWith('https://'))return null;const n=el('img',cls);n.src=url;n.alt='';n.loading='lazy';n.addEventListener('error',()=>n.remove(),{once:true});return n;}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify({version:1,lines:cart}));}catch{storageAvailable=false;}renderCart();}
function quantityControl(value,onChange,label){
  const wrap=el('div','quantity');const input=el('input');input.type='number';input.min='1';input.max='99';input.value=String(value);input.setAttribute('aria-label',label);
  function update(n){n=Math.min(99,Math.max(1,Math.trunc(Number(n))||1));input.value=String(n);onChange(n);}
  const minus=button('−','',()=>update(Number(input.value)-1));minus.setAttribute('aria-label','Decrease '+label.toLowerCase());
  const plus=button('+','',()=>update(Number(input.value)+1));plus.setAttribute('aria-label','Increase '+label.toLowerCase());
  input.addEventListener('change',()=>update(input.value));wrap.append(minus,input,plus);return wrap;
}
function showItem(item,editIndex=null){
  if($('#cart-dialog').open)$('#cart-dialog').close();
  const existing=editIndex!==null?cart[editIndex]:null;
  let picks=existing?structuredClone(existing.selections):{},quantity=existing?.quantity||1;
  const box=$('#item-details');box.replaceChildren();const img=image(item.image,'detail-image');if(img)box.append(img);
  box.append(el('span','eyebrow','FROM THE LOTUS KITCHEN'),el('h2','',item.name),el('p','description',item.description),el('p','price',price(item)));
  const options=el('div','modifier-groups');box.append(options);
  const notesLabel=el('label','notes-label','Special instructions (optional)');const notes=el('textarea');notes.maxLength=300;notes.rows=2;notes.placeholder='Any requests for the kitchen?';notes.value=existing?.notes||'';notesLabel.append(notes);box.append(notesLabel,el('p','field-help','Requests are subject to restaurant confirmation.'));
  const errors=el('p','cart-validation');errors.id='item-validation';errors.setAttribute('aria-live','polite');
  const total=el('p','item-estimate');
  const footer=el('div','item-cart-actions');
  const add=button(existing?'Update cart':'Add to cart','button',()=>{
    const analysis=Core.analyze(item,picks,menuData);if(analysis.errors.length)return;
    const line={contextKey:item.contextKey,quantity,selections:analysis.selections,notes:notes.value.trim(),lastUnitCents:analysis.unitCents};
    const key=Core.lineKey(line.contextKey,line.selections,line.notes);
    const match=cart.findIndex((l,idx)=>idx!==editIndex&&Core.lineKey(l.contextKey,l.selections,l.notes)===key);
    if(match>=0&&cart[match].quantity+quantity>99){errors.textContent='This combination is limited to 99 in the cart.';return;}
    if(existing)cart.splice(editIndex,1);
    const remainingMatch=cart.findIndex(l=>Core.lineKey(l.contextKey,l.selections,l.notes)===key);
    if(remainingMatch>=0)cart[remainingMatch].quantity+=quantity;else cart.push(line);
    persist();$('#item-dialog').close();announce(existing?'Cart updated.':item.name+' added to your cart.');
    if(existing)$('#cart-dialog').showModal();
  });
  footer.append(quantityControl(quantity,n=>{quantity=n;update();},'Item quantity'),add);
  box.append(errors,total,footer,el('p','notice','Draft cart · Availability and prices need final confirmation. No payment or order is placed.'));
  function update(){const analysis=Core.analyze(item,picks,menuData);picks=analysis.selections;errors.textContent=analysis.errors.join(' ');add.disabled=analysis.errors.length>0;add.setAttribute('aria-describedby','item-validation');total.textContent=analysis.unitCents===null?'Price needs confirmation':`Item estimate: ${cash(analysis.unitCents*quantity)} before tax`;
    add.textContent=(existing?'Update cart':'Add to cart')+(analysis.unitCents===null?'':` · ${cash(analysis.unitCents*quantity)}`);
  }
  function drawOptions(){
    const analysis=Core.analyze(item,picks,menuData);picks=analysis.selections;options.replaceChildren();
    for(const row of analysis.rows){const field=el('fieldset','modifier-group');if(row.depth)field.classList.add('nested');field.append(el('legend','',row.group.name));
      field.append(el('p','field-help',(row.min?`Required · Choose at least ${row.min}`:'Optional')+(Number.isFinite(row.max)?` · Up to ${row.max}`:'')));
      function choose(value,checked){const next=structuredClone(picks);if(row.max===1)next[row.path]=value?[value]:[];else next[row.path]=checked?[...new Set([...row.picks,value])]:row.picks.filter(v=>v!==value);picks=next;const focusName=row.path,focusValue=value;drawOptions();const target=[...options.querySelectorAll('input')].find(input=>input.name===focusName&&input.value===focusValue);target?.focus({preventScroll:true});}
      if(row.max===1&&row.min===0){const label=el('label','option-row'),input=el('input');input.type='radio';input.name=row.path;input.value='';input.checked=!row.picks.length;input.addEventListener('change',()=>choose('',true));label.append(input,el('span','','No preference'));field.append(label);}
      for(const option of row.options){const label=el('label','option-row'),input=el('input');input.type=row.max===1?'radio':'checkbox';input.name=row.path;input.value=option.ref;input.checked=row.picks.includes(option.ref);input.disabled=!input.checked&&row.max>1&&row.picks.length>=row.max;input.addEventListener('change',()=>choose(option.ref,input.checked));let amount=Core.cents(option.price);if((option.isDefault&&row.group.defaultOptionsChargePrice==='NO')||option.shouldChargePrice===false)amount=0;label.append(input,el('span','option-name',option.name),el('span','option-price',amount===null?'Confirm price':amount===0?'Included':'+'+cash(amount)));field.append(label);}
      options.append(field);
    }
    update();
  }
  drawOptions();$('#item-dialog').showModal();
}
function render(){
  const q=$('#search').value.trim().toLowerCase(),results=$('#results'),categories=$('#categories');results.replaceChildren();categories.replaceChildren();let count=0;
  for(const [idx,g] of menus[selected].groups.entries()){
    const items=g.items.filter(i=>(i.name+' '+i.description).toLowerCase().includes(q));if(!items.length)continue;count+=items.length;
    const id='group-'+idx,link=el('a','',g.name);link.href='#'+id;categories.append(link);
    const group=el('section','group');group.id=id;const heading=el('div','group-header');heading.append(el('h3','',g.name),el('span','',String(items.length).padStart(2,'0')));group.append(heading);const cards=el('div','cards');
    for(const raw of items){const key=JSON.stringify([menus[selected].id,g.id,raw.id]),i=itemMap.get(key);const card=el('article','item');
      const main=button('','item-main',()=>showItem(i));main.setAttribute('aria-label','Customize '+i.name);const copy=el('div','item-copy');copy.append(el('h4','',i.name),el('p','',i.description));main.append(copy);const img=image(i.image);if(img)main.append(img);
      const action=el('div','card-actions');const add=button(i.hasModifiers?'Choose options +':'Add +','card-add',()=>showItem(i));if(i.outOfStock===true)add.disabled=true;add.setAttribute('aria-label','Add '+i.name+' to cart');action.append(el('span','price',i.outOfStock?'Currently unavailable':price(i)),add);card.append(main,action);cards.append(card);
    }
    group.append(cards);results.append(group);
  }
  if(!count)results.append(el('p','empty','No items found. Try another search or menu.'));results.setAttribute('aria-busy','false');
}
function tabs(){const list=$('#menu-tabs');list.replaceChildren();menus.forEach((m,idx)=>{const b=button(m.name,'',()=>{selected=idx;tabs();render();});b.setAttribute('role','tab');b.setAttribute('aria-selected',String(idx===selected));b.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();selected=e.key==='Home'?0:e.key==='End'?menus.length-1:(idx+(e.key==='ArrowRight'?1:-1)+menus.length)%menus.length;tabs();render();list.children[selected].focus();});list.append(b);});}
function renderCart(){
  const content=$('#cart-lines');content.replaceChildren();let count=0,subtotal=0,tax=0,complete=true,taxComplete=true,changed=false;
  cart.forEach((line,index)=>{
    count+=line.quantity;const item=itemMap.get(line.contextKey),analysis=item?Core.analyze(item,line.selections,menuData):null;
    const valid=analysis&&!analysis.errors.length;const unit=valid?analysis.unitCents:null;if(unit===null)complete=false;else subtotal+=unit*line.quantity;
    const lineTax=valid?Core.estimateTax(item,analysis,line.quantity,menuData):null;if(lineTax===null)taxComplete=false;else tax+=lineTax;
    if(unit!==null&&line.lastUnitCents!==null&&unit!==line.lastUnitCents)changed=true;
    const wrap=el('article','cart-line'),heading=el('div','cart-line-title');heading.append(el('h3','',item?.name||'Item no longer available'),el('strong','',unit===null?'Price to confirm':cash(unit*line.quantity)));wrap.append(heading);
    if(analysis?.options.length)wrap.append(el('p','cart-options',analysis.options.map(entry=>entry.option.name).join(' · ')));
    if(line.notes)wrap.append(el('p','cart-options','Request: '+line.notes));
    if(!valid)wrap.append(el('p','line-warning',analysis?.errors.join(' ')||'This item is missing from the current menu. Please remove it.'));
    const controls=el('div','cart-line-controls');controls.append(quantityControl(line.quantity,n=>{line.quantity=n;persist();},(item?.name||'Item')+' quantity'));
    if(item)controls.append(button('Edit','text-button',()=>showItem(item,index)));
    controls.append(button('Remove','text-button',()=>{cart.splice(index,1);persist();announce('Item removed from cart.');}));wrap.append(controls);content.append(wrap);
  });
  if(!cart.length)content.append(el('div','cart-empty','Your table is waiting. Add something delicious from the menu.'));
  $('#cart-count').textContent=String(count);$('#cart-open').setAttribute('aria-label',`Open cart, ${count} item${count===1?'':'s'}`);
  $('#cart-mobile-count').textContent=String(count);$('#cart-bar').hidden=count===0;
  $('#cart-mobile-subtotal').textContent=complete?cash(subtotal):'Review prices';
  $('#cart-subtotal').textContent=complete?cash(subtotal):'Needs confirmation';
  $('#cart-tax').textContent=cart.length&&complete&&taxComplete?cash(tax):'To be confirmed';
  $('#cart-total').textContent=cart.length&&complete&&taxComplete?cash(subtotal+tax):'To be confirmed';
  $('#cart-changed').hidden=!changed;$('#cart-storage').hidden=storageAvailable;
  $('#cart-summary').hidden=!cart.length;$('#clear-cart').hidden=!cart.length;
}
$('#cart-open').addEventListener('click',()=>{$('#cart-dialog').showModal();});
$('#cart-bar').addEventListener('click',()=>{$('#cart-dialog').showModal();});
$('#clear-cart').addEventListener('click',()=>{cart=[];persist();announce('Cart cleared.');});
$('#close-cart').addEventListener('click',()=>$('#cart-dialog').close());
$('#continue-shopping').addEventListener('click',()=>$('#cart-dialog').close());
$('#close-dialog').addEventListener('click',()=>$('#item-dialog').close());
for(const selector of ['#item-dialog','#cart-dialog'])$(selector).addEventListener('click',e=>{if(e.target===$(selector)){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
$('#search').addEventListener('input',()=>{if(menus.length)render();});
async function readMenu(url){const response=await fetch(url,{signal:AbortSignal.timeout(42000)});if(!response.ok)throw new Error('Menu unavailable');const data=await response.json();if(!Array.isArray(data.menus)||!data.menus.some(m=>m.groups?.length))throw new Error('No menus');return data;}
async function loadMenu(){
  let data,live=false;try{data=await readMenu(config.menuUrl);live=data.mode==='toast-api';}catch{data=await readMenu('menu.json');}
  menus=data.menus.filter(m=>m.groups.length&&!['tiffin','catering'].includes(m.name.trim().toLowerCase()));if(!menus.length)throw new Error('No menus');
  menuData={...data,menus};itemMap=Core.catalogue(menuData);
  const date=new Date(data.fetchedAt).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  $('#source-note').textContent=live?'Synced from Toast · '+date+' · Draft cart. Prices and availability need final confirmation.':'Live sync unavailable · Saved menu from '+date+' · Some item options may be unavailable.';
  $('#source-note').dataset.mode=live?'live':'snapshot';tabs();render();renderCart();
}
loadMenu().catch(()=>{$('#results').replaceChildren(el('p','empty','The menu could not be loaded. Please use Order on Toast to view the current menu.'));$('#results').setAttribute('aria-busy','false');$('#source-note').textContent='Menu temporarily unavailable.';renderCart();});
