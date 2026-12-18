#!/usr/bin/env node
/**
 * After the installer was signed (which changes its bytes), rebuild what auto-update relies on:
 * the .blockmap for differential downloads and sha512/size in latest.yml.
 * Usage: node electron/scripts/refresh-update-metadata.mjs [distDir]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const distDir = path.resolve(process.argv[2] ?? 'dist-desktop');
const ymlPath = path.join(distDir, 'latest.yml');
const yml = fs.readFileSync(ymlPath, 'utf8');

const url = yml.match(/^path:\s*(.+)$/m)?.[1]?.trim();
if (!url) throw new Error(`No "path:" in ${ymlPath}`);
const exePath = path.join(distDir, url);
if (!fs.existsSync(exePath)) throw new Error(`Installer not found: ${exePath}`);

const { appBuilderPath } = require('app-builder-bin');
const out = execFileSync(appBuilderPath, ['blockmap', '-i', exePath, '-o', `${exePath}.blockmap`], { encoding: 'utf8' });
const { sha512, size } = JSON.parse(out.trim().split('\n').pop());
if (!sha512 || !size) throw new Error(`Unexpected blockmap output: ${out}`);

const updated = yml
  .replace(/^(\s*sha512:\s*).+$/gm, `$1${sha512}`)
  .replace(/^(\s*size:\s*)\d+$/gm, `$1${size}`);
fs.writeFileSync(ymlPath, updated);
console.log(`[refresh-update-metadata] ${url}: size ${size}, sha512 ${sha512.slice(0, 16)}…`);
