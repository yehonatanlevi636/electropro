export const quoteRoutes=Object.freeze({quotes:'quote','quote-history':'history','price-list':'catalog','business-profile':'profile'});
export const tabRoutes=Object.freeze(Object.fromEntries(Object.entries(quoteRoutes).map(([route,tab])=>[tab,route])));
export const categoryRoutes=Object.freeze({dashboard:'',calculations:'calc',workspace:'workspace',business:'business',professional:'reference','my-work':'saved'});
export const categoryPaths=Object.freeze(Object.fromEntries(Object.entries(categoryRoutes).map(([route,category])=>[category,route])));
export const routePage=(hash=location.hash)=>hash.replace(/^#/,'').split('/')[0]||'dashboard';
export const quoteTab=(hash=location.hash)=>Object.hasOwn(quoteRoutes,routePage(hash))?quoteRoutes[routePage(hash)]:null;
export const homeCategory=(hash=location.hash)=>Object.hasOwn(categoryRoutes,routePage(hash))?categoryRoutes[routePage(hash)]:null;
export function goRoute(path){if(location.hash!=='#'+path)location.hash=path;}
// The URL is the sole source of truth for overlays. Panels only control their own visibility.
export function mountAppRoutes(){
 const main=document.getElementById('main');
 const sync=()=>{const page=routePage();main.hidden=!!quoteTab()||page==='short-circuit';};
 addEventListener('hashchange',sync);sync();
}
