#!/usr/bin/env node
// Regenerates the progress table in README.md from progress.json.
// Run after editing progress.json: `node scripts/generate-progress-readme.mjs`.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const progressPath = path.join(rootDir, 'progress.json');
const readmePath = path.join(rootDir, 'README.md');

const START = '<!-- PROGRESS:TABLE:START -->';
const END = '<!-- PROGRESS:TABLE:END -->';

function buildTable(progress) {
  const header = '| Task | Status | Priority | Requirements done |\n|---|---|---|---|';
  const rows = progress.tasks.map((task) => {
    const label = progress.statusLegend[task.status] ?? task.status;
    const title = task.link ? `[${task.title}](./${task.link})` : task.title;
    return `| ${title} | ${label} | ${task.priority} | ${task.requirementsDone} / ${task.requirementsTotal} |`;
  });
  const note = '\nStatus lives in `progress.json`. The table above is generated from it — do not edit it by hand; run `node scripts/generate-progress-readme.mjs` after changing `progress.json`.';
  return [START, header, ...rows, END + note].join('\n');
}

const progress = JSON.parse(readFileSync(progressPath, 'utf8'));
const readme = readFileSync(readmePath, 'utf8');

const startIdx = readme.indexOf(START);
const endIdx = readme.indexOf(END);
if (startIdx === -1 || endIdx === -1) {
  throw new Error(`Could not find ${START} / ${END} markers in README.md`);
}
const endOfBlock = readme.indexOf('\n', readme.indexOf(END)) + 1;
const before = readme.slice(0, startIdx);
const after = readme.slice(endOfBlock);

writeFileSync(readmePath, before + buildTable(progress) + '\n' + after);
console.log('README.md progress table regenerated from progress.json');
