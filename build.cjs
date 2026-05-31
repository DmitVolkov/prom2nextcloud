const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

console.log('🚀 Начинаем сборку...');

if (!fs.existsSync('dist')) {
  fs.mkdirSync('dist', { recursive: true });
  console.log('📁 Создана папка dist');
}

const entryFile = path.join(process.cwd(), 'src/main.mjs');
const outFile = path.join(process.cwd(), 'dist/bundle.mjs'); // Изменили .cjs -> .mjs

esbuild
  .build({
    entryPoints: [entryFile],
    bundle: true,
    platform: 'node',
    target: 'node18',
    format: 'esm', // Изменили 'cjs' -> 'esm'
    outfile: outFile,
    external: [],
    logLevel: 'info',
    banner: {
      js: '#!/usr/bin/env node\n',
    },
  })
  .then(() => {
    console.log('✅ Сборка завершена!');
    const stats = fs.statSync(outFile);
    console.log(`📄 ${outFile} (${(stats.size / 1024).toFixed(2)} KB)`);

    console.log('\n📦 Собираем бинарник...');
    const { exec } = require('child_process');
    // Изменили входной файл на .mjs
    exec(
      `pkg ${outFile} --target node18-linux-x64 --output dist/prom2nextcloud --options no-warnings`,
      (error, stdout, stderr) => {
        if (error) {
          console.error('❌ Ошибка сборки бинарника:', error);
          return;
        }
        console.log('✅ Бинарник создан: dist/prom2nextcloud');
        const stats = fs.statSync('dist/prom2nextcloud');
        console.log(`📊 Размер: ${(stats.size / 1024 / 1024).toFixed(2)} MB`);

        console.log('\n🔍 Проверка бинарника:');
        const { execSync } = require('child_process');
        try {
          const fileInfo = execSync('file dist/prom2nextcloud').toString();
          console.log(fileInfo);
        } catch (e) {}
      },
    );
  })
  .catch((error) => {
    console.error('❌ Ошибка сборки:', error);
    process.exit(1);
  });
