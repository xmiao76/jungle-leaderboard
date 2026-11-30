import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { JUNGLE_GAME_PROMPT, JUNGLE_GAME_PROMPT_PATH, JUNGLE_GAME_PROMPT_URL } from './jungle-prompt';

describe('the published Jungle game prompt', () => {
  it('is the canonical repository prompt, byte for byte', () => {
    const canonical = readFileSync(new URL('../../wasm_sample/jungle_prompt.md', import.meta.url), 'utf8');
    expect(JUNGLE_GAME_PROMPT).toBe(canonical);
    expect(JUNGLE_GAME_PROMPT).toContain('# Jungle Game — standalone web edition and Arena entrant requirements');
    expect(JUNGLE_GAME_PROMPT).toContain('## Arena admission checklist');
  });

  it('names its source path and GitHub location', () => {
    expect(JUNGLE_GAME_PROMPT_PATH).toBe('wasm_sample/jungle_prompt.md');
    expect(JUNGLE_GAME_PROMPT_URL).toBe('https://github.com/xmiao76/jungle-leaderboard/blob/main/wasm_sample/jungle_prompt.md');
  });
});
