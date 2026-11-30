// The leaderboard at / is live: it renders GET api/leaderboard (every published program with
// its Elo standing, except the reference program: the opponent every upload round plays is the
// Arena's test opponent, not a competitor). The database is shared by every spec in a run, and
// other specs publish programs and (in match.spec) play one rated match, so assertions compare
// the page against the API, and rating changes are asserted relatively, never as fixed numbers.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { SAMPLE, SAMPLE_SHA, setFastPlay, shaOf, startMatch } from './arena';

interface Standing {
  sha256: string;
  title: string;
  githubUrl: string;
  rating: number;
  ratedMatches: number;
  wins: number;
  losses: number;
  draws: number;
  provisional: boolean;
}

async function standings(page: Page): Promise<Standing[]> {
  const response = await page.request.get('api/leaderboard');
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { entries: Standing[] }).entries;
}

const board = (page: Page) => page.locator('#leaderboard');
const rows = (page: Page) => board(page).locator('tbody tr[data-sha]');
const rowFor = (page: Page, sha: string) => board(page).locator(`tbody tr[data-sha="${sha}"]`);

test('shows every published program at its API standing, fresh ones at 1000 provisional', async ({ page }) => {
  const api = await standings(page);
  expect(api.length).toBeGreaterThanOrEqual(5); // the e2e fixtures; the seeded reference is left out
  // The reference program (the seed sample) is published and playable, but not ranked.
  expect(api.map((e) => e.sha256)).not.toContain(SAMPLE_SHA);

  await page.goto('./');
  await expect(board(page)).toHaveAttribute('data-state', 'ready');
  await expect(rows(page)).toHaveCount(api.length);
  await expect(board(page).locator('[data-lb-podium] li[data-sha]')).toHaveCount(3);

  // The page renders the API's order exactly.
  const domShas = await rows(page).evaluateAll((trs) => trs.map((tr) => tr.getAttribute('data-sha')));
  expect(domShas).toEqual(api.map((e) => e.sha256));

  // Nor is it on the page, by hash or by name.
  await expect(rowFor(page, SAMPLE_SHA)).toHaveCount(0);
  await expect(board(page).locator('[data-f="title"]', { hasText: SAMPLE })).toHaveCount(0);

  // A published program is there, under its own name, with a relative Arena link.
  const entrantSha = shaOf('test-entrant-1.1.0.wasm');
  const entrantStanding = api.find((e) => e.sha256 === entrantSha)!;
  const entrant = rowFor(page, entrantSha);
  await expect(entrant.locator('[data-f="title"]')).toHaveText(entrantStanding.title);
  // The fixtures declare the official model platform, shown under Model.
  await expect(entrant.locator('[data-f="modelPlatform"]')).toHaveText('official');
  await expect(entrant.locator('[data-f="arena"]')).toHaveAttribute('href', new RegExp(`arena/\\?left=${entrantSha}$`));

  // GitHub links keep their destination but are labelled with the repository owner's name, in rows and on the podium.
  const ownerName = (standing: Standing) => new URL(standing.githubUrl).pathname.split('/')[1]!;
  await expect(entrant.locator('[data-f="github"]')).toHaveText(ownerName(entrantStanding));
  await expect(entrant.locator('[data-f="github"]')).toHaveAttribute('href', entrantStanding.githubUrl);
  const leader = api[0]!;
  await expect(board(page).locator(`[data-lb-podium] li[data-sha="${leader.sha256}"] [data-f="github"]`)).toHaveText(ownerName(leader));

  // A program that has never played a rated match sits at 1000, provisional, 0–0–0.
  const fresh = rowFor(page, shaOf('late-hang.wasm'));
  await expect(fresh.locator('[data-f="rating"]')).toHaveText('1000');
  await expect(fresh.locator('[data-f="provisional"]')).toBeVisible();
  await expect(fresh.locator('[data-f="matches"]')).toHaveText('0');
  await expect(fresh.locator('[data-f="record"]')).toHaveText('0–0–0');
  await expect(fresh.locator('[data-f="modelPlatform"]')).toBeVisible();
});

test('shows its empty state when nothing is published', async ({ page }) => {
  await page.route('**/api/leaderboard', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ entries: [] }) }),
  );
  await page.goto('./');
  await expect(board(page)).toHaveAttribute('data-state', 'empty');
  await expect(board(page)).toContainText('No programs have been published yet');
});

test('shows its error state when the API fails, and retry recovers', async ({ page }) => {
  let failing = true;
  await page.route('**/api/leaderboard', (route) =>
    failing ? route.fulfill({ status: 503, body: 'The leaderboard is temporarily unavailable.' }) : route.continue(),
  );
  await page.goto('./');
  await expect(board(page)).toHaveAttribute('data-state', 'error');

  failing = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(board(page)).toHaveAttribute('data-state', 'ready');
  await expect(rows(page).first()).toBeVisible();
});

test('a rated match against the reference moves the uploaded program on the leaderboard', async ({ page }) => {
  test.setTimeout(240_000);
  const leftSha = shaOf('test-entrant-1.1.0.wasm');
  const was = (await standings(page)).find((e) => e.sha256 === leftSha)!;

  await page.goto(`arena/?left=${leftSha}&right=${SAMPLE_SHA}`);
  await expect(page.locator('[data-page="arena"][data-booted="true"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('rated-badge')).toHaveText('Rated match');
  await page.getByTestId('seed').fill('20261122');
  await page.getByTestId('seed').blur();
  await setFastPlay(page);
  await startMatch(page);
  await expect(page.getByTestId('match-result-dialog')).toBeVisible({ timeout: 170_000 });
  await expect(page.getByTestId('match-rating')).toHaveAttribute('data-state', 'counted', { timeout: 30_000 });

  // The match counts for both programs, but only the uploaded one is ranked.
  const after = await standings(page);
  expect(after.map((e) => e.sha256)).not.toContain(SAMPLE_SHA);
  const now = after.find((e) => e.sha256 === leftSha)!;
  expect(now.rating).not.toBe(was.rating);
  expect(now.ratedMatches).toBe(was.ratedMatches + 1);
  expect(now.wins - was.wins + (now.losses - was.losses) + (now.draws - was.draws)).toBe(2);

  await page.goto('./');
  await expect(board(page)).toHaveAttribute('data-state', 'ready');
  const row = rowFor(page, leftSha);
  await expect(row.locator('[data-f="rating"]')).toHaveText(String(Math.round(now.rating)));
  await expect(row.locator('[data-f="matches"]')).toHaveText(String(now.ratedMatches));
  await expect(row.locator('[data-f="record"]')).toHaveText(`${now.wins}–${now.losses}–${now.draws}`);
  await expect(rowFor(page, SAMPLE_SHA)).toHaveCount(0);
  // The page still renders the API's order exactly.
  const domShas = await rows(page).evaluateAll((trs) => trs.map((tr) => tr.getAttribute('data-sha')));
  expect(domShas).toEqual(after.map((e) => e.sha256));
});
