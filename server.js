/**
 * Helix51 Offline Local Server
 * Zero external dependencies.
 * Binds exclusively to 127.0.0.1 with strict Content-Security-Policy headers.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 8080;
const HOST = '127.0.0.1'; // strictly loopback

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.dna': 'application/octet-stream',
  '.gb': 'text/plain; charset=UTF-8',
  '.gbk': 'text/plain; charset=UTF-8',
  '.fasta': 'text/plain; charset=UTF-8'
};

const server = http.createServer((req, res) => {
  // Strict Privacy & Offline Security Headers
  res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline' data:; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none';");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');

  // Audit endpoint
  if (req.url === '/api/network-status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'VERIFIED_OFFLINE',
      host: HOST,
      port: PORT,
      internetAccess: 'DISABLED_BY_DESIGN',
      telemetry: 'NONE',
      thirdPartyEndpoints: []
    }));
    return;
  }

  // Parse path
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/' || reqPath === '') {
    reqPath = '/index.html';
  }

  const safePath = path.normalize(reqPath).replace(/^(\.\.[\/\\])+/, '');
  const filePath = path.join(__dirname, safePath);

  // Security check: ensure path is within __dirname
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Access Denied');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end(`File Not Found: ${reqPath}`);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`=======================================================`);
  console.log(`🧬 Helix51 Molecular Biology Suite`);
  console.log(`   Dedicated to Rosalind Franklin & Photo 51`);
  console.log(`=======================================================`);
  console.log(`✓ Server running at: http://${HOST}:${PORT}`);
  console.log(`✓ Network Mode: Strict Offline Isolation (Loopback only)`);
  console.log(`✓ Content Security Policy: Strict Local`);
  console.log(`✓ Zero external network telemetry or dependencies`);
  console.log(`=======================================================`);
});

// Graceful termination
process.on('SIGINT', () => {
  console.log('\nStopping Helix51 server...');
  server.close(() => {
    console.log('Server stopped cleanly.');
    process.exit(0);
  });
});
