import type { ReplayState } from "./replay-state.ts";

export function replayValidation(replay: ReplayState) {
  const { session, prediction, telemetryHistory, history } = replay;
  const boundaries = telemetryHistory.flatMap((event, index) => index > 0 && event.run_id !== telemetryHistory[index - 1].run_id
    ? [{ from: telemetryHistory[index - 1].run_id, to: event.run_id, source: event.source_index, buffer: event.buffer_size }] : []);
  const transition = boundaries.at(-1);
  const previous = transition ? history.findLast(event => event.run_id === transition.from) : undefined;
  const next = transition ? history.find(event => event.run_id === transition.to && event.window_end_source_index >= transition.source) : undefined;
  const valid = session?.window_ready && prediction?.run_id === session.current_run_id ? prediction : null;
  return { transition, previous, next, valid };
}
