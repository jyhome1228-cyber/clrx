import fs from 'node:fs';
import assert from 'node:assert/strict';

const origin='https://clrx.co.kr/';
const key='f3497b45abee207548c10d138520f2bc';

function readUrls(xml){
  const urls=[...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m=>m[1].replace(/&amp;/g,'&'));
  assert.ok(urls.length>0 && urls.length<=10000,'Invalid sitemap URL count');
  assert.equal(new Set(urls).size,urls.length,'Duplicate sitemap URLs');
  for(const url of urls){
    const u=new URL(url);
    assert.equal(u.origin,new URL(origin).origin,'Unexpected sitemap host: '+url);
    assert.ok(u.pathname.startsWith('/'),'Invalid sitemap path: '+url);
  }
  return urls;
}

const urls=readUrls(fs.readFileSync('sitemap.xml','utf8'));
assert.match(key,/^[a-f0-9]{32}$/);
assert.equal(fs.readFileSync(key+'.txt','utf8').trim(),key,'IndexNow key file mismatch');

if(process.argv.includes('--test')){
  console.log('Validated '+urls.length+' unique CLRX sitemap URLs and IndexNow key.');
  process.exit(0);
}

const request=url=>fetch(url,{signal:AbortSignal.timeout(15000),cache:'no-store',redirect:'follow'});
async function ready(){
  const [keyResponse,sitemapResponse,robotsResponse,llmsResponse]=await Promise.all([
    request(origin+key+'.txt'),request(origin+'sitemap.xml'),request(origin+'robots.txt'),request(origin+'llms.txt')
  ]);
  assert.equal(keyResponse.status,200,'IndexNow key file unavailable');
  assert.equal((await keyResponse.text()).trim(),key,'Live IndexNow key mismatch');
  assert.equal(sitemapResponse.status,200,'Live sitemap unavailable');
  assert.deepEqual(readUrls(await sitemapResponse.text()).sort(),[...urls].sort(),'Live sitemap differs from repository');
  assert.equal(robotsResponse.status,200,'robots.txt unavailable');
  assert.ok((await robotsResponse.text()).includes('OAI-SearchBot'),'AI search crawler policy not deployed');
  assert.equal(llmsResponse.status,200,'llms.txt unavailable');
  for(let i=0;i<urls.length;i+=5){
    await Promise.all(urls.slice(i,i+5).map(async url=>{
      const response=await request(url);
      assert.equal(response.status,200,'URL unavailable: '+url);
      const html=await response.text();
      assert.ok(/<title>[^<]+<\/title>/.test(html),'Missing title: '+url);
      assert.ok(html.includes('<link rel="canonical" href="'+url+'">'),'Canonical mismatch: '+url);
      assert.ok(!/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html),'Noindex URL in sitemap: '+url);
      if(url===origin)assert.ok(html.includes('"@type":"Organization"'),'Homepage Organization schema missing');
      if(url.includes('/products/s-01/')||url.includes('/products/s-02/')||url.includes('/products/s-02a/'))assert.ok(html.includes('"@type":"Product"'),'Product schema missing: '+url);
      assert.ok(!html.includes('Water-Soluble CTSF'),'Legacy CTSF material label remains: '+url);
    }));
  }
  console.log('Verified '+urls.length+' live URLs, canonical tags, titles, robots and llms.txt.');
}
for(let attempt=1;;attempt++){
  try{await ready();break;}
  catch(error){
    if(attempt===12)throw error;
    console.log('Waiting for GitHub Pages deployment: '+attempt+'/12 — '+error.message);
    await new Promise(resolve=>setTimeout(resolve,30000));
  }
}
const response=await fetch('https://api.indexnow.org/indexnow',{
  method:'POST',
  headers:{'Content-Type':'application/json; charset=utf-8'},
  body:JSON.stringify({host:'clrx.co.kr',key,keyLocation:origin+key+'.txt',urlList:urls}),
  signal:AbortSignal.timeout(30000)
});
console.log('IndexNow HTTP '+response.status+' for '+urls.length+' CLRX URLs.');
if(![200,202].includes(response.status))throw new Error('IndexNow rejected submission: '+response.status+' '+(await response.text()).slice(0,300));
