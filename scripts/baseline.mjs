import { writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false,
  logLevel: 'silent',
  server: { middlewareMode: true },
  appType: 'custom',
});
try {
  const { baselineReport, saveFixtures } = await server.ssrLoadModule('/src/baseline/report.ts');
  if (process.argv.includes('--write-fixtures')) {
    await writeFile('src/baseline/fixtures/v1.json', `${JSON.stringify(saveFixtures(), null, 2)}\n`);
  } else if (process.argv.includes('--write-report')) {
    await writeFile('docs/baseline-report.json', `${JSON.stringify(baselineReport(), null, 2)}\n`);
  } else {
    console.log(JSON.stringify(baselineReport(), null, 2));
  }
} finally {
  await server.close();
}
