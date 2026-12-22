import { defineConfig } from 'playwright/test';
export default defineConfig({
  testDir:'.', testMatch:'**/*.spec.ts', workers:1, retries:0, forbidOnly:true, timeout:60000,
  reporter:[['./reporter.ts']], use:{trace:'off',screenshot:'off',video:'off',serviceWorkers:'block'},
  projects:[
   { name:'desktop',use:{browserName:'chromium',viewport:{width:1440,height:960}}},
   { name:'phone',use:{browserName:'webkit',isMobile:true,hasTouch:true,viewport:{width:390,height:844}}},
   { name:'narrow',use:{browserName:'chromium',viewport:{width:320,height:800}}}
  ]
});
