// Reads the two public revision markers. Never takes credentials, cookies or redirects.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const [origin,expected,releasePath,nativePath]=process.argv.slice(2);
assert(['https://spellful.com','https://staging.spellful.com','http://localhost:5173'].includes(origin),'Unknown deployment');
assert.match(expected,/^[a-f0-9]{40}$/);
const release=JSON.parse(await readFile(releasePath,'utf8'));
assert.match(release.sourceRevision,/^[a-f0-9]{40}$/);
assert.match(release.sha256,/^[a-f0-9]{64}$/);
async function read(path){
 const response=await fetch(origin+path,{redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(20000)});
 assert.equal(response.status,200,path+' unavailable');
 return response.json();
}
const [web,api]=await Promise.all([read('/spellful-build.json'),read('/api/health')]);
assert.equal(api.status,'ok');
assert.equal(api.revision,release.sourceRevision,'API package mismatch');
assert([expected,release.sourceRevision].includes(web.revision),'Unexpected web build');
assert.equal(web.packageSha256,release.sha256,'Archive mismatch');
const proof={utc:new Date().toISOString(),web:web.revision,api:api.revision,packageSha256:release.sha256,native:'unverified'};
if(nativePath){
 const native=JSON.parse(await readFile(nativePath,'utf8'));
 assert.equal(native.apiOrigin,origin);
 assert.equal(native.bundleId,'com.spellful.app');
 assert([release.sourceRevision,expected].includes(native.sourceCommit),'Native revision mismatch');
 assert.match(native.webAssetsSha256,/^[a-f0-9]{64}$/);
 assert.match(String(native.build),/^[1-9][0-9]*$/);
 proof.native={commit:native.sourceCommit,build:native.build,assets:native.webAssetsSha256};
}
console.log(JSON.stringify(proof));
