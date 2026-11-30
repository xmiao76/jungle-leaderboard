// The leaderboard invites visitors to build a contender: homepage CTA -> the full generation
// prompt (sourced directly from wasm_sample/jungle_prompt.md) -> one-click copy -> Upload.
import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures';

test('the homepage invitation opens the complete copyable Jungle prompt', async ({ page }) => {
  const prompt = readFileSync(new URL('../../wasm_sample/jungle_prompt.md', import.meta.url), 'utf8');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as unknown as { __copiedPrompt?: string }).__copiedPrompt = text;
        },
      },
    });
  });

  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Build your own Jungle game', exact: true })).toBeVisible();
  await page.getByTestId('view-build-prompt').click();

  await expect(page).toHaveURL(/\/build-your-own\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Build your own Jungle game' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'wasm_sample/jungle_prompt.md' })).toHaveAttribute(
    'href',
    'https://github.com/xmiao76/jungle-leaderboard/blob/main/wasm_sample/jungle_prompt.md',
  );

  const promptText = page.getByTestId('jungle-prompt');
  await expect(promptText).toHaveValue(prompt);

  await page.getByTestId('copy-jungle-prompt').click();
  await expect(page.locator('[data-copy-status]')).toContainText('Copied');
  const copied = await page.evaluate(() => (window as unknown as { __copiedPrompt?: string }).__copiedPrompt);
  expect(copied).toBe(prompt);

  await page.getByTestId('upload-finished-game').click();
  await expect(page.locator('[data-page="upload"][data-booted="true"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('import-input')).toBeAttached();
});
