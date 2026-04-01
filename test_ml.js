const http = require('http');

const req = http.request({
  hostname: 'localhost', port: 5001,
  path: '/health', method: 'GET'
}, res => {
  let body = '';
  res.on('data', c => body += c);
  res.on('end', () => {
    console.log('ML Service (port 5001):', body || 'empty response');
  });
});
req.on('error', e => console.log('ML Service error:', e.message));
req.end();
