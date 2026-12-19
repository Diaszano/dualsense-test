// Browser smoke tests against the built site in dist/. Named *.e2e.ts so a plain `bun test`
// (unit tests) skips them; run with `bun run test:e2e`.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { chromium, type Browser, type Page } from 'playwright';

const BASE = '/dualsense-test';
const DIST = new URL('../../dist', import.meta.url).pathname;

let server: ReturnType<typeof Bun.serve>;
let browser: Browser;

/** Serves dist/ under the site's base path, resolving folders to their index.html. */
async function serveDist(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith(BASE)) return new Response('Not found', { status: 404 });
  const path = DIST + decodeURIComponent(pathname.slice(BASE.length));
  for (const candidate of [path, `${path}/index.html`, `${path}index.html`]) {
    const file = Bun.file(candidate);
    if (!candidate.endsWith('/') && (await file.exists())) return new Response(file);
  }
  return new Response('Not found', { status: 404 });
}

/** Opens the workbench and collects JavaScript and console errors raised while it loads. */
async function open(): Promise<{ page: Page; errors: string[] }> {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const response = await page.goto(`http://localhost:${server.port}${BASE}/`);
  expect(response?.status()).toBe(200);
  await page.waitForLoadState('networkidle');
  return { page, errors };
}

beforeAll(async () => {
  if (!(await Bun.file(`${DIST}/index.html`).exists())) {
    throw new Error('dist/ is missing: run `bun run build` first.');
  }
  server = Bun.serve({ port: 0, fetch: serveDist });
  browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
});

afterAll(async () => {
  await browser?.close();
  server?.stop();
});

describe('workbench', () => {
  test('permite reproduzir uma gravação temporária', async () => {
    const { page, errors } = await open();
    const loaded = await page.evaluate(async () => {
      const bytes = new Uint8Array(8044);
      const view = new DataView(bytes.buffer);
      const write = (offset: number, text: string) =>
        [...text].forEach((char, index) => view.setUint8(offset + index, char.charCodeAt(0)));
      write(0, 'RIFF');
      view.setUint32(4, bytes.length - 8, true);
      write(8, 'WAVEfmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, 8000, true);
      view.setUint32(28, 8000, true);
      view.setUint16(32, 1, true);
      view.setUint16(34, 8, true);
      write(36, 'data');
      view.setUint32(40, bytes.length - 44, true);
      bytes.fill(128, 44);
      const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
      try {
        const audio = new Audio(url);
        return await new Promise<boolean>((resolve) => {
          audio.onloadeddata = () => resolve(true);
          audio.onerror = () => resolve(false);
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    });
    expect(loaded).toBe(true);
    expect(errors).toEqual([]);
    await page.close();
  }, 30_000);
  test('loads with 3D canvas and no console or CSP errors', async () => {
    const { page, errors } = await open();
    expect(await page.locator('h1').textContent()).toBe('Bancada de diagnóstico');
    await page.waitForSelector('#stage canvas', { timeout: 15_000 });
    expect(await page.locator('#stage canvas').count()).toBe(1);
    expect(errors).toEqual([]);
    await page.close();
  }, 30_000);

  test('toggles theme cleanly', async () => {
    const { page, errors } = await open();
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme ?? '');
    const before = await theme();
    await page.locator('#themeToggle').click();
    const after = await theme();
    expect(after).not.toBe(before);
    expect(['light', 'dark']).toContain(after);
    expect(errors).toEqual([]);
    await page.close();
  }, 30_000);

  test('opens and closes credits modal with base-prefixed asset links', async () => {
    const { page, errors } = await open();
    await page.locator('#creditsBtn').click();
    expect(await page.locator('#modal').evaluate((el: HTMLDialogElement) => el.open)).toBe(true);
    const hrefs = await page
      .locator('#dialogBody a[href*="/assets/"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) {
      expect(href).toStartWith(`${BASE}/assets/`);
    }
    await page.locator('#close').click();
    expect(await page.locator('#modal').evaluate((el: HTMLDialogElement) => el.open)).toBe(false);
    expect(errors).toEqual([]);
    await page.close();
  }, 30_000);

  test('activates demo mode and updates state', async () => {
    const { page, errors } = await open();
    await page.locator('#demo').click();
    expect(await page.locator('#state').textContent()).toBe('Demonstração');
    expect(errors).toEqual([]);
    await page.close();
  }, 30_000);

  test('brand link navigates to base without 404', async () => {
    const { page, errors } = await open();
    const [response] = await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle' }),
      page.locator('.brand').click(),
    ]);
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe(`${BASE}/`);
    expect(errors).toEqual([]);
    await page.close();
  }, 30_000);
});
