const http = require('http');

const mlPost = (path, body) => new Promise(resolve => {
  const data = JSON.stringify(body);
  const req = http.request({
    hostname: 'localhost', port: 5001,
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

(async () => {
  const base = 'D:\\HausRAGen-main\\HausRAGen\\dataSet\\enhanced TAP\\Enhanced TAP.txt';

  // Test all the queries from the benchmark ground truth
  const tests = [
    '早上7点打开卧室灯',
    '温度高于28度时打开空调',
    '晚上10点关闭所有灯光',
    '检测到运动时打开客厅灯',
    '日落时关闭窗帘',
    '离家时关闭所有灯光',
    '门锁被打开时发送通知',
    '回家时打开玄关灯',
  ];

  for (const query of tests) {
    const r = await mlPost('/code-search', { query, search_files: [base], k: 5 });
    const top = r.results?.[0] || r;
    console.log(`"${query}"`);
    if (top && top.error) {
      console.log('  ERROR:', top.error);
    } else if (Array.isArray(top)) {
      top.slice(0, 3).forEach((item, i) => {
        console.log(`  ${i+1}. [${item.score?.toFixed(3)}] "${item.alias}"`);
      });
    } else {
      console.log('  Unexpected response:', JSON.stringify(top).substring(0, 200));
    }
  }
})();
