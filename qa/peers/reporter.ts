import type {Reporter, TestCase,TestResult} from 'playwright/types/testReporter';
export default class Evidence implements Reporter {
 onTestEnd(test:TestCase,result:TestResult){
   console.log(JSON.stringify({project:test.parent.project()?.name,scenario:test.title.match(/T\d{2}[a-z]?/)?.[0],status:result.status,duration_ms:result.duration}));
 }
 onError(){console.error('Runner error. Inspect privately, never upload unredacted traces.')}
 printsToStdio(){return true}
}
