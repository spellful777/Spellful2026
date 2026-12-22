import {test,type Browser,type BrowserContext,type Page} from 'playwright/test';
import {resolve,isAbsolute} from 'node:path';
const contexts=new Set<BrowserContext>();
test.afterEach(async()=>{const active=[...contexts];contexts.clear();await Promise.all(active.map(item=>item.close()))});
export function fixture(name:string):string{
 if(!/^[A-Z0-9_]+$/i.test(name))throw Error('Invalid fixture name');
 const value=process.env['PEER_'+name];
 if(!value)throw Error('Missing fixture PEER_'+name);
 return value;
}
export function target(){
 const url=new URL(fixture('BASE_URL'));
 const local=['localhost','127.0.0.1'].includes(url.hostname);
 if(!['http:','https:'].includes(url.protocol))throw Error('Expected a test web origin');
 if(!local&&!(url.protocol==='https:'&&['staging.spellful.com'].includes(url.host)))throw Error('Non-production only');
 if(fixture('SYNTHETIC_ONLY')!=='yes'||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('Explicit isolated synthetic deployment required');
 return url.origin;
}
export async function actor(browser:Browser,name:'A'|'B'|'C'|'STAFF',scenario:string):Promise<Page>{
 const baseURL=target();
 const {viewport,isMobile,hasTouch}=test.info().project.use;
 const dir=fixture('STATE_DIR');
 if(!isAbsolute(dir)||!/^T\d{2}[-\w]*$/.test(scenario))throw Error('Use external storage-state files for each scenario');
 const storageState=resolve(dir,test.info().project.name,scenario,name+'.json');
 const context=await browser.newContext({baseURL,viewport,isMobile,hasTouch,serviceWorkers:'block',storageState});
 contexts.add(context);
 await context.route('**/*',route=>new URL(route.request().url()).origin===baseURL?route.continue():route.abort());
 return context.newPage();
}
