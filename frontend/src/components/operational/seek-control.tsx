"use client";
import { useState } from "react";
import { useMonitor } from "@/hooks/use-monitor";
import { Panel } from "../ui";

export function SeekControl() {
  const { replay: { session }, seek, busy, backend } = useMonitor();
  const [value, setValue] = useState("");
  const index = Number(value);
  const invalid = !value.trim() || !Number.isSafeInteger(index) || index < 0;
  return <Panel title="Seek replay" subtitle="Original CSV source index">
    <form onSubmit={event => { event.preventDefault(); if (!invalid && session) void seek(index); }}>
      <label className="field-label">Target source index
        <input aria-label="Seek source index" type="number" min="0" step="1" value={value} onChange={event => setValue(event.target.value)} placeholder="Enter a source index" />
      </label>
      <button disabled={!session || invalid || busy || backend !== "connected"} type="submit">Seek and pause</button>
    </form>
    <p className="caption">Seeking clears the temporal buffer, counters and received histories. Replay pauses; Resume collects a new window. The index must belong to the selected runs. The backend validates it.</p>
    <p className="caption">Next source index: {session?.next_source_index ?? "Unavailable"}. Source index is not the cursor or raw row ID.</p>
  </Panel>;
}
