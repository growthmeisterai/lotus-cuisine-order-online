'use strict';

// Read-only Toast menu adapter. Credentials and bearer tokens stay on the server.
const REQUIRED = ['TOAST_API_BASE_URL', 'TOAST_CLIENT_ID', 'TOAST_CLIENT_SECRET', 'TOAST_RESTAURANT_GUID'];
let tokenCache = null;
let menuCache = null;
let pendingMenu = null;
class ToastError extends Error {
  constructor(code, stage, upstreamStatus) { super(code); Object.assign(this, { code, stage, upstreamStatus }); }
}
function configuration() {
  const missing = REQUIRED.filter(key => !process.env[key]?.trim());
  if (missing.length) throw new ToastError('TOAST_CONFIGURATION_MISSING', 'configuration');
  let url;
  try { url = new URL(process.env.TOAST_API_BASE_URL.trim()); } catch { throw new ToastError('TOAST_CONFIGURATION_INVALID', 'configuration'); }
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.toasttab.com') || url.username || url.password || url.port || url.search || url.hash || !['', '/'].includes(url.pathname)) {
    throw new ToastError('TOAST_CONFIGURATION_INVALID', 'configuration');
  }
  const restaurantGuid = process.env.TOAST_RESTAURANT_GUID.trim();
  if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(restaurantGuid)) throw new ToastError('TOAST_RESTAURANT_GUID_INVALID', 'configuration');
  return { origin: url.origin, restaurantGuid, clientId: process.env.TOAST_CLIENT_ID.trim(), clientSecret: process.env.TOAST_CLIENT_SECRET.trim() };
}
async function requestJson(url, options, stage) {
  let response;
  try { response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(12000) }); }
  catch { throw new ToastError('TOAST_CONNECTION_FAILED', stage); }
  if (!response.ok) {
    const error = new ToastError(stage === 'authentication' ? 'TOAST_AUTHENTICATION_FAILED' : 'TOAST_MENU_REQUEST_FAILED', stage, response.status);
    // Classify upstream text locally; never return or log the text itself.
    let detail = '';
    try { detail = (await response.text()).slice(0, 10000).toLowerCase(); } catch {}
    if (response.status === 403) {
      error.reason = /scope|permission/.test(detail) ? 'SCOPE_OR_PERMISSION_DENIED'
        : /restaurant|location/.test(detail) ? 'RESTAURANT_ACCESS_DENIED'
        : 'ACCESS_DENIED';
    }
    if (response.status === 404) error.reason = 'RESTAURANT_OR_PUBLISHED_MENU_NOT_FOUND';
    throw error;
  }
  try { return await response.json(); } catch { throw new ToastError('TOAST_RESPONSE_INVALID', stage); }
}
async function accessToken(config) {
  if (tokenCache && tokenCache.expires > Date.now()) return tokenCache.value;
  const body = await requestJson(`${config.origin}/authentication/v1/authentication/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ clientId: config.clientId, clientSecret: config.clientSecret, userAccessType: 'TOAST_MACHINE_CLIENT' })
  }, 'authentication');
  const token = body.token;
  if (!token?.accessToken || typeof token.accessToken !== 'string') throw new ToastError('TOAST_RESPONSE_INVALID', 'authentication');
  const lifetime = Number(token.expiresIn);
  tokenCache = { value: token.accessToken, expires: Date.now() + (Number.isFinite(lifetime) && lifetime > 60 ? lifetime - 60 : 0) * 1000 };
  return tokenCache.value;
}
function publicOnline(entity) {
  // Missing visibility inherits the parent; an explicit list must allow Toast Online Ordering.
  return !Array.isArray(entity.visibility) || entity.visibility.includes('TOAST_ONLINE_ORDERING');
}
function photo(item) {
  const value = item.image || item.highResImage || item.images?.[0];
  return typeof value === 'string' && value.startsWith('https://') ? value : null;
}
function normalizeMenu(payload, restaurantGuid) {
  if (!payload || !Array.isArray(payload.menus)) throw new ToastError('TOAST_RESPONSE_INVALID', 'menu');
  if (payload.restaurantGuid && payload.restaurantGuid.toLowerCase() !== restaurantGuid.toLowerCase()) throw new ToastError('TOAST_RESTAURANT_MISMATCH', 'menu');
  function groups(nodes, parent = '') {
    const result = [];
    for (const group of nodes || []) {
      if (!publicOnline(group)) continue;
      const name = parent ? `${parent} / ${group.name}` : group.name;
      const items = (group.menuItems || []).filter(publicOnline).map(item => ({
        id: item.guid, groupId: group.guid, name: item.name, description: item.description || '',
        // Variable/size/time prices need quoting; never advertise them as a fixed base price.
        prices: item.pricingStrategy === 'BASE_PRICE' && typeof item.price === 'number' && Number.isFinite(item.price) && item.price >= 0 ? [item.price] : [],
        pricingStrategy: item.pricingStrategy || null,
        image: photo(item), outOfStock: null, hasModifiers: (item.modifierGroupReferences || []).length > 0,
        modifierGroupReferences: item.modifierGroupReferences || [],
        taxInfo: Array.isArray(item.taxInfo) ? item.taxInfo : [], taxInclusion: item.taxInclusion || null
      }));
      if (items.length) result.push({ id: group.guid, name, items });
      result.push(...groups(group.menuGroups, name));
    }
    return result;
  }
  const menus = payload.menus.filter(publicOnline).filter(menu => !['tiffin', 'catering'].includes(menu.name.trim().toLowerCase())).map(menu => ({ id: menu.guid, name: menu.name, groups: groups(menu.menuGroups) })).filter(menu => menu.groups.length);
  if (!menus.length) throw new ToastError('TOAST_NO_ONLINE_MENUS', 'menu');
  const pick = (record, fields) => Object.fromEntries(fields.filter(key => record[key] !== undefined).map(key => [key, record[key]]));
  const references = (source, fields) => Object.fromEntries(Object.entries(source || {}).filter(([, value]) => value && typeof value === 'object' && value.guid).map(([key, value]) => [key, pick(value, fields)]));
  const modifierGroups = references(payload.modifierGroupReferences, ['guid', 'referenceId', 'name', 'visibility', 'pricingStrategy', 'pricingRules', 'defaultOptionsChargePrice', 'defaultOptionsSubstitutionPricing', 'minSelections', 'maxSelections', 'requiredMode', 'isMultiSelect', 'preModifierGroupReference', 'modifierOptionReferences']);
  const modifierOptions = references(payload.modifierOptionReferences, ['guid', 'referenceId', 'name', 'visibility', 'price', 'pricingStrategy', 'pricingRules', 'isDefault', 'shouldChargePrice', 'allowsDuplicates', 'modifierGroupReferences', 'taxInfo', 'modifierOptionTaxInfo']);
  const allItems = menus.flatMap(menu => menu.groups.flatMap(group => group.items));
  const taxSummary = { itemsWithTaxReferences: allItems.filter(item => item.taxInfo.length).length, taxInclusionModes: [...new Set(allItems.map(item => item.taxInclusion).filter(Boolean))], taxRateCountInMenu: Array.isArray(payload.taxRates) ? payload.taxRates.length : 0 };
  return { modifierGroups, modifierOptions, taxSummary, mode: 'toast-api', fetchedAt: new Date().toISOString(), lastUpdated: payload.lastUpdated || null,
    source: 'Toast Menus V2 API', availabilityVerified: false, checkoutEnabled: false, menus };
}
async function loadMenu() {
  const config = configuration();
  const token = await accessToken(config);
  let payload;
  try {
    payload = await requestJson(`${config.origin}/menus/v2/menus`, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'Toast-Restaurant-External-ID': config.restaurantGuid } }, 'menu');
  } catch (error) {
    if (error.upstreamStatus === 401) tokenCache = null;
    throw error;
  }
  const result = normalizeMenu(payload, config.restaurantGuid);
  // Tax configuration is optional: insufficient configuration scope must not hide the menu.
  try {
    const rates = await requestJson(`${config.origin}/config/v2/taxRates`, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'Toast-Restaurant-External-ID': config.restaurantGuid } }, 'tax');
    if (!Array.isArray(rates)) throw new ToastError('TOAST_RESPONSE_INVALID', 'tax');
    result.taxConfiguration = { status: 'available', complete: false, rates: rates.map(rate => ({ id: rate.guid, name: rate.name, rate: rate.rate, type: rate.type, roundingType: rate.roundingType, taxTable: rate.taxTable })) };
  } catch (error) {
    result.taxConfiguration = { status: error.upstreamStatus === 403 ? 'access-denied' : 'unavailable', rates: [] };
  }
  return result;
}
async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' }); }
  try {
    if (!menuCache || menuCache.expires <= Date.now()) {
      if (!pendingMenu) pendingMenu = loadMenu().then(data => { menuCache = { data, expires: Date.now() + 60000 }; return data; }).finally(() => { pendingMenu = null; });
      await pendingMenu;
    }
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, must-revalidate');
    return res.status(200).json(menuCache.data);
  } catch (error) {
    const safe = error instanceof ToastError ? { error: error.code, stage: error.stage, upstreamStatus: error.upstreamStatus || null, reason: error.reason || null } : { error: 'TOAST_CONNECTION_FAILED', stage: 'menu' };
    // Never log upstream bodies, request headers, configuration values or raw exceptions.
    console.error('Toast menu read failed', safe);
    return res.status(503).json({ ...safe, message: 'Live menu unavailable. No ordering or payment is enabled.' });
  }
}
module.exports = handler;
module.exports.normalizeMenu = normalizeMenu;
