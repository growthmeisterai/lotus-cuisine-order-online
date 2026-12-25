const {test}=require('node:test');
const assert=require('node:assert/strict');
const guid='daa95be5-e0ec-44e1-9928-934ceaf46045';
const online=['TOAST_ONLINE_ORDERING'];
const fixture={restaurantGuid:guid,menus:[{guid:'menu',name:'Food',visibility:online,menuGroups:[{guid:'group',name:'Curries',visibility:online,menuItems:[{guid:'one',name:'Paneer',price:18.95,pricingStrategy:'BASE_PRICE',visibility:online,modifierGroupReferences:[1]},{guid:'private',name:'Staff meal',price:1,visibility:['POS']},{guid:'variable',name:'Sized portion',price:0,pricingStrategy:'SIZE_PRICE',visibility:online}],menuGroups:[{guid:'child',name:'Specials',visibility:online,menuItems:[{guid:'two',name:'Curry',price:20,pricingStrategy:'BASE_PRICE',visibility:online}]}]}]},{guid:'pos',name:'Staff',visibility:['POS'],menuGroups:[]}]};
function fresh(){delete require.cache[require.resolve('../api/menu.js')];return require('../api/menu.js');}
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};}
test('online-only visibility, nested groups, modifier references and variable prices',()=>{
 const data=fresh().normalizeMenu(fixture,guid);assert.equal(data.menus.length,1);assert.equal(data.menus[0].groups.length,2);assert.equal(data.menus[0].groups[1].name,'Curries / Specials');const items=data.menus[0].groups[0].items;assert.equal(items.length,2);assert.deepEqual(items[0].prices,[18.95]);assert.equal(items[0].outOfStock,null);assert.deepEqual(items[1].prices,[]);assert.equal(data.checkoutEnabled,false);
});
test('rejects mismatched restaurant and menus without online items',()=>{const {normalizeMenu}=fresh();assert.throws(()=>normalizeMenu({...fixture,restaurantGuid:'other'},guid),/MISMATCH/);assert.throws(()=>normalizeMenu({menus:[]},guid),/NO_ONLINE_MENUS/);});
test('read-only method guard makes no upstream requests',async()=>{const handler=fresh(),res=response();await handler({method:'POST'},res);assert.equal(res.statusCode,405);assert.equal(res.headers.Allow,'GET');});
test('auth and menu reads stay server-side; warm cache avoids another login',async()=>{
 const oldFetch=global.fetch,oldEnv={...process.env};Object.assign(process.env,{TOAST_API_BASE_URL:'https://ws-api.toasttab.com',TOAST_CLIENT_ID:'test-client',TOAST_CLIENT_SECRET:'test-secret',TOAST_RESTAURANT_GUID:guid});let calls=[];
 global.fetch=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>url.includes('authentication')?{token:{accessToken:'test-token',expiresIn:3600}}:fixture};};
 try{const handler=fresh(),res=response();await handler({method:'GET'},res);assert.equal(res.statusCode,200);assert.equal(calls.length,3);assert.equal(JSON.parse(calls[0].options.body).userAccessType,'TOAST_MACHINE_CLIENT');assert.equal(calls[1].options.headers['Toast-Restaurant-External-ID'],guid);assert.equal(calls[1].options.headers.Authorization,'Bearer test-token');assert(!JSON.stringify(res.body).includes('test-secret'));assert(!JSON.stringify(res.body).includes('test-token'));await handler({method:'GET'},response());assert.equal(calls.length,3);}finally{global.fetch=oldFetch;process.env=oldEnv;}
});
test('upstream auth rejection returns only safe diagnostics, never its response body',async()=>{
 const oldFetch=global.fetch,oldEnv={...process.env},oldError=console.error;Object.assign(process.env,{TOAST_API_BASE_URL:'https://ws-api.toasttab.com',TOAST_CLIENT_ID:'test-client',TOAST_CLIENT_SECRET:'test-secret',TOAST_RESTAURANT_GUID:guid});let logged='';console.error=(...args)=>{logged=JSON.stringify(args)};global.fetch=async()=>({ok:false,status:401,json:async()=>({secret:'upstream-secret'})});
 try{const res=response();await fresh()({method:'GET'},res);assert.equal(res.statusCode,503);assert.equal(res.body.stage,'authentication');assert.equal(res.body.upstreamStatus,401);assert.equal(res.headers['Cache-Control'],'no-store');assert(!JSON.stringify(res.body).includes('upstream-secret'));assert(!logged.includes('test-secret'));}finally{global.fetch=oldFetch;process.env=oldEnv;console.error=oldError;}
});
