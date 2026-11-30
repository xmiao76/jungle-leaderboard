import junglePrompt from '../../wasm_sample/jungle_prompt.md?raw';
import { SITE } from './site';

/**
 * The complete game-generation prompt, imported at build time directly from its
 * canonical repository file so the website can never publish a stale copy.
 */
export const JUNGLE_GAME_PROMPT = junglePrompt;
export const JUNGLE_GAME_PROMPT_PATH = 'wasm_sample/jungle_prompt.md';
export const JUNGLE_GAME_PROMPT_URL = `${SITE.repoUrl}/blob/main/${JUNGLE_GAME_PROMPT_PATH}`;
