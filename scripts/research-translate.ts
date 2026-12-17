import {readResearch} from '../server/research/store.ts';
import {translateIntroductions} from '../server/research/introductions.ts';

const selected = process.argv.find(arg => arg.startsWith('--locales='))?.slice('--locales='.length).split(',');
const state = await readResearch();
const result = await translateIntroductions(state.items, selected);
console.info(JSON.stringify({researchTranslationComplete: true, ...result}));
if (result.failures) process.exitCode = 1;
