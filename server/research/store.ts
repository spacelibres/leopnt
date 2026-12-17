import {readFile, mkdir, writeFile, rename} from 'node:fs/promises';
import path from 'node:path';
import type {ResearchItem} from './feeds.ts';

export const researchDir = () => path.resolve(process.env.RESEARCH_DIR || '.cache/research');
export type SourceStatus = {name: string; status: 'ok' | 'failed'; count: number; error?: string};
export type ResearchState = {updatedAt: string | null; items: ResearchItem[]; sources: SourceStatus[]; coverage: string};
export async function readResearch(): Promise<ResearchState> {
  try {return JSON.parse(await readFile(path.join(researchDir(), 'index.json'), 'utf8'));}
  catch (e: any) {if (e.code !== 'ENOENT') throw e; return {updatedAt: null, items: [], sources: [], coverage: '配置源的关键词检索，非全球穷尽；新闻标题及摘要未经独立实验验证。'};}
}
export async function atomicWrite(file: string, value: string) {
  await mkdir(path.dirname(file), {recursive: true});
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, value); await rename(temp, file);
}
export async function saveResearch(state: ResearchState) {
  await atomicWrite(path.join(researchDir(), 'index.json'), JSON.stringify(state, null, 2));
}
