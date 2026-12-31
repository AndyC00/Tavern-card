import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

export async function gameplayRows() {
  const chat = await readFile(new URL('../fixtures/advanced-gameplay.jsonl', import.meta.url), 'utf8');
  return chat.trim().split('\n').slice(1).map(JSON.parse);
}

export async function withBrowser(server, run) {
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  try {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
    try {
      await run(browser, 'http://127.0.0.1:' + server.address().port);
    } finally {
      await browser.close();
    }
  } finally {
    server.closeAllConnections();
    await new Promise(ok => server.close(ok));
  }
}
