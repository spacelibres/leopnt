import {onScopeDispose, shallowReactive} from 'vue';
import type {AnalysisReport, AnalysisSettings, OrbitRecord} from '@/lib/starlink';

export function useAnalysis() {
  let worker: Worker | null = null;
  function cancel() {
    worker?.terminate();
    worker = null;
    state.busy = false;
  }

  function run(records: OrbitRecord[], settings: AnalysisSettings) {
    cancel();
    Object.assign(state, {report: null, busy: true, progress: 0, error: ''});
    try {
      const task = new Worker(new URL('../workers/analysis.worker.ts', import.meta.url), {type: 'module'});
      worker = task;
      task.onmessage = ({data}) => {
        if (task !== worker) return;
        if (data.type === 'progress') {
          state.progress = data.value;
          return;
        }
        if (data.type === 'result') state.report = data.report;
        else state.error = data.error;
        cancel();
      };
      task.onerror = (event) => {
        if (task !== worker) return;
        state.error = event.message || '计算线程无法启动，请使用文档中的服务端 API。';
        cancel();
      };
      task.postMessage({records, settings});
    } catch (error) {
      state.error = error instanceof Error ? error.message : '计算线程不可用';
      cancel();
    }
  }

  const state = shallowReactive({
    report: null as AnalysisReport | null,
    busy: false,
    progress: 0,
    error: '',
    run,
    cancel,
  });
  onScopeDispose(cancel);
  return state;
}
