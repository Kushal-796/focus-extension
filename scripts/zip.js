const fs = require('fs');
const archiver = require('archiver');
const path = require('path');

const distDir = path.resolve(__dirname, '..', 'dist');
const outPath = path.resolve(__dirname, '..', 'focus-extension.zip');

if (!fs.existsSync(path.join(distDir, 'manifest.json'))) {
  console.error('Run "npm run build" before packaging.');
  process.exit(1);
}

const output = fs.createWriteStream(outPath);
const archive = archiver('zip', { zlib: { level: 9 } });

output.on('close', () => {
  console.log('Created', outPath, `(${archive.pointer()} bytes)`);
});

archive.on('error', (err) => {
  throw err;
});

archive.pipe(output);
archive.directory(distDir, false);
archive.finalize();
