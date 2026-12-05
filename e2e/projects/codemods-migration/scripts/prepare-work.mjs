import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

prepareWork();

function prepareWork() {
  const projectRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..'
  );
  const fixturesDir = path.join(projectRoot, 'fixtures');
  const workDir = path.join(projectRoot, 'work');

  fs.rmSync(workDir, { recursive: true, force: true });
  fs.cpSync(fixturesDir, workDir, { recursive: true });
  console.log('Prepared work/ from fixtures/.');
}
