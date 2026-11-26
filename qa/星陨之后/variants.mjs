import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32 } from 'node:zlib';
import { bottomRegexId, readCardPng, sha256, validateArtifact } from './artifact.mjs';

const luHandler = "选('#开局-王').onclick = () => 开局('陆知行');";
const variants = [
  ['NEG-START', '星陨之后-QA-陆线开局断开', card => {
    const greeting = card.data.first_mes;
    if (greeting.split(luHandler).length !== 2) throw new Error('Expected exactly one 陆 start handler');
    card.first_mes = card.data.first_mes = greeting.replace(luHandler, "选('#开局-王').onclick = null;");
  }],
  ['NEG-BAR', '星陨之后-QA-底部状态栏正则停用', card => {
    card.data.extensions.regex_scripts.find(rule => rule.id === bottomRegexId).disabled = true;
  }],
];

function encodeCharaChunk(card) {
  const data = Buffer.from(`chara\0${Buffer.from(JSON.stringify(card), 'utf8').toString('base64')}`, 'ascii');
  const chunk = Buffer.alloc(data.length + 12);
  chunk.writeUInt32BE(data.length);
  chunk.write('tEXt', 4, 'ascii');
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return chunk;
}

function makeVariants(originalPngBuffer) {
  validateArtifact(originalPngBuffer);
  const { card: original, start, end } = readCardPng(originalPngBuffer);
  if (original.name !== '星陨之后') throw new Error('Variant input must be the original 星陨之后 card, not a test copy');
  return variants.map(([id, name, mutate]) => {
    const card = structuredClone(original);
    card.name = card.data.name = name;
    mutate(card);
    const png = Buffer.concat([originalPngBuffer.subarray(0, start), encodeCharaChunk(card), originalPngBuffer.subarray(end)]);
    return { id, filename: `${name}.png`, png, sha256: sha256(png) };
  });
}

/** Return the deterministic SHA-256 for each CLI negative-control PNG, without disk I/O. */
export function variantHashes(originalPngBuffer) {
  return Object.fromEntries(makeVariants(originalPngBuffer).map(({ id, sha256 }) => [id, sha256]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 4) throw new Error('Usage: node qa/星陨之后/variants.mjs <existing-original-png> <new-output-dir>');
    const original = readFileSync(process.argv[2]);
    const copies = makeVariants(original);
    const outputDir = resolve(process.argv[3]);
    // Require a new directory and use exclusive creation, even if a file appears after mkdir.
    mkdirSync(outputDir);
    for (const { id, filename, png, sha256 } of copies) {
      const path = resolve(outputDir, filename);
      writeFileSync(path, png, { flag: 'wx' });
      console.log(`${id}\t${sha256}\t${path}`);
    }
  } catch (error) {
    console.error(`Variant generation failed: ${error.message}`);
    process.exitCode = 1;
  }
}
