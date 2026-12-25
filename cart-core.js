(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.LotusCart=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const cents = n => typeof n==='number'&&Number.isFinite(n)&&n>=0 ? Math.round((n+Number.EPSILON)*100) : null;
  const online = n => !Array.isArray(n.visibility)||n.visibility.includes('TOAST_ONLINE_ORDERING');
  function catalogue(data){const map=new Map();for(const m of data.menus||[])for(const g of m.groups||[])for(const i of g.items||[]){const key=JSON.stringify([m.id,g.id,i.id]);map.set(key,{...i,contextKey:key,menuId:m.id,groupId:g.id});}return map;}
  function analyze(item,raw,data){
    const rows=[],errors=[],chosen=Object.create(null),options=[];let unit=cents(item.prices?.length===1?item.prices[0]:null),quote=unit===null;
    if(item.outOfStock===true)errors.push('This item is unavailable.');
    if(item.hasModifiers&&!item.modifierGroupReferences?.length)errors.push('Customization is unavailable for this saved item. Please try again when the menu refreshes.');
    function walk(refs,prefix,depth){
      if(depth>8){errors.push('These options require confirmation.');return;}
      for(const ref of refs||[]){const path=prefix+String(ref),group=data.modifierGroups?.[ref];
        if(!group){errors.push('Item options have changed or are unavailable.');continue;}if(!online(group))continue;
        const available=(group.modifierOptionReferences||[]).map(r=>({ref:String(r),...data.modifierOptions?.[r]})).filter(o=>o.guid&&online(o));
        const hasSaved=Object.hasOwn(raw||{},path),input=hasSaved&&Array.isArray(raw[path])?raw[path].map(String):available.filter(o=>o.isDefault).map(o=>o.ref);
        const picks=[...new Set(input)].filter(r=>available.some(o=>o.ref===r));
        if(picks.length!==input.length)errors.push(`${group.name}: review options that have changed.`);
        chosen[path]=picks;
        const min=Math.max(Number(group.minSelections)||0,group.requiredMode==='REQUIRED'?1:0);
        const max=group.isMultiSelect===false?1:Number(group.maxSelections)>0?Number(group.maxSelections):Infinity;
        if(picks.length<min)errors.push(`${group.name}: choose at least ${min}.`);
        if(picks.length>max)errors.push(`${group.name}: choose no more than ${max}.`);
        rows.push({path,group,options:available,picks,min,max,depth});
        if(![undefined,null,'NONE'].includes(group.pricingStrategy)||group.defaultOptionsSubstitutionPricing==='YES'||group.preModifierGroupReference!=null)quote=true;
        for(const ref of picks){const option=available.find(o=>o.ref===ref);options.push({path,ref,option});let amount=cents(option.price);
          if(option.isDefault&&group.defaultOptionsChargePrice==='NO')amount=0;
          if(option.shouldChargePrice===false)amount=0;
          if((option.pricingStrategy&&option.pricingStrategy!=='BASE_PRICE')||amount===null)quote=true;
          else if(unit!==null)unit+=amount;
          walk(option.modifierGroupReferences,`${path}/${ref}/`,depth+1);
        }
      }
    }
    walk(item.modifierGroupReferences,'',0);
    if(quote)unit=null;
    return {rows,errors,selections:chosen,options,unitCents:unit};
  }
  function lineKey(contextKey,selections,notes){return JSON.stringify([contextKey,Object.entries(selections).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,[...v].sort()]),String(notes||'').trim()]);}
  function roundTax(centsValue,rate,mode){
    if(typeof rate!=='number'||!Number.isFinite(rate)||rate<0||rate>1)return null;
    const digits=String(rate).split('.')[1]?.length||0,denominator=10**digits,numerator=Math.round(rate*denominator),value=centsValue*numerator;
    if(!Number.isSafeInteger(value))return null;
    const base=Math.floor(value/denominator),remainder=value%denominator,half=denominator/2;
    if(mode==='ALWAYS_UP')return base+(remainder>0?1:0);
    if(mode==='ALWAYS_DOWN')return base;
    if(remainder===half)return mode==='HALF_EVEN'?base+(base%2):base+1;
    return base+(remainder>half?1:0);
  }
  function estimateTax(item,analysis,quantity,data){
    if(analysis.unitCents===null||data.mode!=='toast-api')return null;
    if(item.taxInclusion==='TAX_INCLUDED')return 0;
    if(item.taxInclusion!=='TAX_NOT_INCLUDED')return null;
    const rates=new Map((data.taxConfiguration?.rates||[]).map(t=>[t.id,t]));
    function tax(amount,refs){if(!Array.isArray(refs)||!refs.length)return null;let result=0;for(const ref of refs){const t=rates.get(ref);if(!t||t.type!=='PERCENT'||!['HALF_EVEN','HALF_UP','ALWAYS_UP','ALWAYS_DOWN'].includes(t.roundingType))return null;const n=roundTax(amount*quantity,t.rate,t.roundingType);if(n===null)return null;result+=n;}return result;}
    let total=tax(cents(item.prices[0]),item.taxInfo);if(total===null)return null;
    for(const entry of analysis.options){const g=data.modifierGroups[entry.path.split('/').at(-1)],o=entry.option;let amount=cents(o.price);if((o.isDefault&&g?.defaultOptionsChargePrice==='NO')||o.shouldChargePrice===false)amount=0;if(!amount)continue;const refs=o.modifierOptionTaxInfo?.overrideItemTaxRates?o.modifierOptionTaxInfo.taxRateGuids:item.taxInfo;const n=tax(amount,refs);if(n===null)return null;total+=n;}
    return total;
  }
  function restore(value){
    if(!value||value.version!==1||!Array.isArray(value.lines))return [];
    return value.lines.slice(0,100).filter(l=>l&&typeof l.contextKey==='string'&&l.contextKey.length<1000&&Number.isInteger(l.quantity)&&l.quantity>=1&&l.quantity<=99&&l.selections&&typeof l.selections==='object'&&!Array.isArray(l.selections)).map(l=>({contextKey:l.contextKey,quantity:l.quantity,selections:Object.fromEntries(Object.entries(l.selections).slice(0,100).filter(([k,v])=>k.length<1000&&Array.isArray(v)&&v.length<100).map(([k,v])=>[k,v.filter(x=>typeof x==='string'||typeof x==='number').map(String)])),notes:typeof l.notes==='string'?l.notes.slice(0,300):'',lastUnitCents:Number.isSafeInteger(l.lastUnitCents)?l.lastUnitCents:null}));
  }
  return {cents,catalogue,analyze,lineKey,estimateTax,roundTax,restore};
});
