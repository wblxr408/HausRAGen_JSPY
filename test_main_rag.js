const http = require('http');

const post = (path, body) => new Promise(resolve => {
  const data = JSON.stringify(body);
  const req = http.request({
    hostname: 'localhost', port: 3003,
    path, method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
  }, res => {
    let body = '';
    res.on('data', c => body += c);
    res.on('end', () => {
      try { resolve(JSON.parse(body)); }
      catch { resolve({ error: body.substring(0, 300) }); }
    });
  });
  req.on('error', e => resolve({ error: e.message }));
  req.write(data);
  req.end();
});

const get = (path) => new Promise(resolve => {
  const req = http.request({
    hostname: 'localhost', port: 3003,
    path, method: 'GET'
  }, res => {
    let body = '';
    res.on('data', c => body += c);
    res.on('end', () => {
      try { resolve(JSON.parse(body)); }
      catch { resolve({ error: body.substring(0, 300) }); }
    });
  });
  req.on('error', e => resolve({ error: e.message }));
  req.end();
});

(async () => {
  // Check rules count
  const status = await get('/api/system-status');
  console.log('System status:', JSON.stringify(status).substring(0, 500));

  // Test retrieve-taps with minSimilarity=0
  const r = await post('/api/retrieve-taps', { query: '早上7点打开卧室灯', topK: 3, minSimilarity: 0 });
  console.log('\nretrieve-taps (minSim=0):');
  const items = r.results?.[0]?.results || [];
  console.log(`  Count: ${items.length}`);
  items.forEach((item, i) => {
    console.log(`  ${i+1}. [${item.id}] "${item.metadata?.alias}" sim=${item.similarity?.toFixed(3)}`);
  });

  // Test tap-rules
  const tapRules = await get('/api/tap-rules');
  console.log('\n/api/tap-rules:', JSON.stringify(tapRules).substring(0, 300));

  // Test ML code-search
  const mlSearch = await new Promise(resolve => {
    const data = JSON.stringify({ query: '早上7点打开卧室灯', search_files: [], k: 3 });
    const req = http.request({
      hostname: 'localhost', port: 5001,
      path: '/code-search', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
    }, res => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch { resolve({ error: body.substring(0, 300) }); }
      });
    });
    req.on('error', e => resolve({ error: e.message }));
    req.write(data);
    req.end();
  });
  console.log('\nML /code-search:', JSON.stringify(mlSearch).substring(0, 500));
})();
