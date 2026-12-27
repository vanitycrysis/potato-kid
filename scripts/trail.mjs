// `npm run trail `: every team of four on the trail (src/trail/play.ts), through Vite so the
// rules and numbers load exactly as the game loads them.
import { runnerImport } from 'vite';

const { module } = await runnerImport('./src/trail/play.ts');
console.log(module.report());
