import type { Alert, Prediction, ReplayEvent, Session, Telemetry } from "./contracts.ts";
export const TELEMETRY_LIMIT = 300;
export const PREDICTION_LIMIT = 300;
export const ALERT_LIMIT = 10000;
export interface ReplayState {
  session: Session | null; telemetry: Telemetry | null; prediction: Prediction | null;
  history: Prediction[]; telemetryHistory: Telemetry[]; alerts: Alert[]; benign: number; dos: number; alertCount: number;
  lastSequence: number; incomplete: boolean; error: string | null;
}
export const initialReplay: ReplayState = { session: null, telemetry: null, prediction: null,
  history: [], telemetryHistory: [], alerts: [], benign: 0, dos: 0, alertCount: 0, lastSequence: -1, incomplete: false, error: null };
export type ReplayAction = { type: "session"; session: Session } | { type: "event"; event: ReplayEvent }
  | { type: "clear" } | { type: "gap" } | { type: "error"; message: string | null };
function sessionUpdate(state: ReplayState, session: Session): ReplayState {
  if (!state.session || state.session.session_id !== session.session_id) return { ...initialReplay, session };
  if (session.generation < state.session.generation || session.event_sequence < state.session.event_sequence) return state;
  if (session.generation > state.session.generation) return { ...initialReplay, session, lastSequence: state.lastSequence };
  const lost = session.cursor > state.session.cursor && state.lastSequence >= 0;
  const clear = session.buffer_size === 0 || session.current_run_id !== state.session.current_run_id || lost;
  return { ...state, session, incomplete: state.incomplete || lost,
    telemetry: clear ? null : state.telemetry, prediction: clear ? null : state.prediction };
}
export function replayReducer(state: ReplayState, action: ReplayAction): ReplayState {
  if (action.type === "clear") return { ...initialReplay };
  if (action.type === "gap") return { ...state, incomplete: true };
  if (action.type === "error") return { ...state, error: action.message };
  if (action.type === "session") return sessionUpdate(state, action.session);
  const event = action.event;
  if (event.event_type === "error" && event.session_id === "unknown") return { ...state, error: event.message, incomplete: true };
  if (!state.session || event.session_id !== state.session.session_id || event.generation < state.session.generation) return state;
  if (event.event_sequence <= state.lastSequence) return state;
  let next = event.generation > state.session.generation
    ? { ...initialReplay, session: { ...state.session, generation: event.generation } } : { ...state };
  next = { ...next, lastSequence: event.event_sequence,
    incomplete: next.incomplete || (state.lastSequence >= 0 && event.event_sequence > state.lastSequence + 1) };
  if (event.event_type === "replay_status" || event.event_type === "replay_complete") {
    const updated = sessionUpdate(next, event);
    return { ...updated, lastSequence: event.event_sequence,
      incomplete: updated.incomplete || event.emitted_predictions > updated.benign + updated.dos };
  }
  if (event.event_type === "error") return { ...next, error: event.message, incomplete: true };
  const session = next.session!;
  const fresh = event.event_sequence > session.event_sequence;
  if (event.event_type === "telemetry") {
    next = { ...next, telemetryHistory: [...next.telemetryHistory, event].slice(-TELEMETRY_LIMIT) };
    if (!fresh) return next;
    return { ...next, telemetry: event,
      prediction: event.buffer_size < 10 || next.prediction?.run_id !== event.run_id ? null : next.prediction,
      session: { ...session, cursor: session.cursor + 1, next_source_index: null,
        event_sequence: event.event_sequence, current_run_id: event.run_id, buffer_size: event.buffer_size,
        window_ready: event.window_ready, emitted_observations: session.emitted_observations + 1 } };
  }
  if (event.event_type === "prediction") return { ...next,
    prediction: fresh ? event : next.prediction, history: [...next.history, event].slice(-PREDICTION_LIMIT),
    benign: next.benign + Number(event.prediction_code === 0), dos: next.dos + Number(event.prediction_code === 1),
    session: fresh ? { ...session, event_sequence: event.event_sequence, emitted_predictions: session.emitted_predictions + 1 } : session };
  return { ...next, alerts: [event, ...next.alerts].slice(0, ALERT_LIMIT), alertCount: next.alertCount + 1 };
}
