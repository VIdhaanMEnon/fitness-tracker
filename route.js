"use client";

import { useEffect, useState, useCallback } from "react";

const RANKS = [
  { name: "E", threshold: 0.0 },
  { name: "D", threshold: 0.15 },
  { name: "C", threshold: 0.35 },
  { name: "B", threshold: 0.55 },
  { name: "A", threshold: 0.75 },
  { name: "S", threshold: 1.0 },
];

const HARDER_TASKS = [
  "30 push ups, no stopping",
  "45 min uninterrupted reading, no phone",
  "Cold shower, full 3 minutes",
  "1 hour deep work block, phone in another room",
  "5km walk or run, no music",
  "Write a full page reflection on why you failed yesterday",
  "No sugar, entire day",
  "Wake up before 6am and log the time",
];

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}
function uid() {
  return Math.random().toString(36).slice(2, 9);
}
function getRank(progress) {
  let r = RANKS[0];
  for (const tier of RANKS) if (progress >= tier.threshold) r = tier;
  return r.name;
}

export default function Home() {
  const [state, setState] = useState(null);
  const [newTask, setNewTask] = useState("");
  const [newWeight, setNewWeight] = useState("");
  const [saving, setSaving] = useState(false);

  const save = useCallback(async (s) => {
    setSaving(true);
    await fetch("/api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s),
    });
    setSaving(false);
  }, []);

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/state");
      const data = await res.json();
      const today = todayStr();
      if (data.lastCommitDate && data.lastCommitDate !== today) {
        const allDoneLastTime =
          data.tasks.length > 0 && data.tasks.every((t) => t.done);
        if (data.tasks.length > 0 && !allDoneLastTime) {
          applyFailureMut(data, "Missed day: " + data.lastCommitDate);
        }
        data.tasks.forEach((t) => (t.done = false));
        data.penalties.forEach((t) => (t.done = false));
      }
      setState(data);
    })();
  }, []);

  function applyFailureMut(s, reason) {
    s.level = Math.max(0, s.level - 1);
    s.streak = 0;
    s.points = Math.max(0, s.points - 15);
    const pool = HARDER_TASKS.filter(
      (h) => !s.penalties.some((p) => p.text === h)
    );
    const pick = pool.length
      ? pool[Math.floor(Math.random() * pool.length)]
      : HARDER_TASKS[Math.floor(Math.random() * HARDER_TASKS.length)];
    s.penalties.push({ id: uid(), text: pick, done: false });
    s.log.unshift({ date: todayStr(), msg: reason + ' — level down, penalty: "' + pick + '"', type: "fail" });
    s.log = s.log.slice(0, 40);
  }

  function update(mutator) {
    setState((prev) => {
      const next = structuredClone(prev);
      mutator(next);
      save(next);
      return next;
    });
  }

  function addTask() {
    if (!newTask.trim()) return;
    update((s) => s.tasks.push({ id: uid(), text: newTask.trim(), done: false }));
    setNewTask("");
  }
  function removeTask(id) {
    update((s) => (s.tasks = s.tasks.filter((t) => t.id !== id)));
  }
  function toggleTask(id, isPenalty) {
    update((s) => {
      const list = isPenalty ? s.penalties : s.tasks;
      const t = list.find((x) => x.id === id);
      if (t) t.done = !t.done;
    });
  }
  function logWeight() {
    const val = parseFloat(newWeight);
    if (isNaN(val) || val <= 0) return;
    update((s) => {
      s.weightCurrent = val;
      s.weightLog.unshift({ date: todayStr(), weight: val });
      s.weightLog = s.weightLog.slice(0, 60);
    });
    setNewWeight("");
  }
  function commitDay() {
    update((s) => {
      if (s.tasks.length === 0 && s.penalties.length === 0) return;
      const unfinishedPenalties = s.penalties.filter((p) => !p.done);
      if (unfinishedPenalties.length > 0) {
        s.level = 0;
        s.streak = 0;
        s.points = 0;
        s.penalties = [];
        s.log.unshift({ date: todayStr(), msg: "Penalty task(s) not completed — FULL RESET to Level 0.", type: "fail" });
      } else {
        if (s.penalties.length > 0) {
          s.penalties = [];
          s.points += 10;
          s.log.unshift({ date: todayStr(), msg: "All penalty tasks cleared. Back on track.", type: "ok" });
        }
        const allDone = s.tasks.length > 0 && s.tasks.every((t) => t.done);
        if (allDone) {
          s.points += 10;
          s.streak += 1;
          if (s.points >= (s.level + 1) * 50) {
            s.level += 1;
            s.log.unshift({ date: todayStr(), msg: "LEVEL UP -> " + s.level, type: "ok" });
          }
          s.log.unshift({ date: todayStr(), msg: "All daily tasks complete. +10 points.", type: "ok" });
        } else {
          applyFailureMut(s, "Daily tasks incomplete");
        }
      }
      s.log = s.log.slice(0, 40);
      s.tasks.forEach((t) => (t.done = false));
      s.lastCommitDate = todayStr();
    });
  }

  if (!state) {
    return (
      <div style={styles.body}>
        <div style={{ ...styles.wrap, color: "#8a8a95", fontSize: 13 }}>Loading...</div>
      </div>
    );
  }

  const totalToLose = state.weightStart - state.weightGoal;
  const lostSoFar = state.weightStart - state.weightCurrent;
  let progress = totalToLose > 0 ? lostSoFar / totalToLose : 0;
  progress = Math.max(0, Math.min(1, progress));

  return (
    <div style={styles.body}>
      <div style={styles.wrap}>
        <h1 style={styles.h1}>Discipline Tracker {saving && <span style={{fontSize:10, color:'#8a8a95'}}>· saving…</span>}</h1>
        <div style={styles.sub}>complete every daily task, every day. miss one and pay for it.</div>

        <div style={styles.statbar}>
          <Stat label="Level" value={state.level} color="#6ee7b7" />
          <Stat label="Points" value={state.points} color="#7dd3fc" />
          <Stat label="Streak" value={state.streak} color="#ffb84d" />
        </div>

        {state.penalties.length > 0 && (
          <div style={{ ...styles.panel, borderColor: "#ff5d5d33" }}>
            <h2 style={{ ...styles.h2, color: "#ff5d5d" }}>⚠ Penalty Tasks — complete or reset to Level 0</h2>
            {state.penalties.map((t) => (
              <TaskRow key={t.id} t={t} onToggle={() => toggleTask(t.id, true)} danger />
            ))}
          </div>
        )}

        <div style={styles.panel}>
          <h2 style={styles.h2}>
            Weight Rank <span style={styles.badge}>{getRank(progress)}-Rank</span>
          </h2>
          <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginBottom: 10 }}>
            <div style={{ fontSize: 26, fontWeight: 600, color: "#6ee7b7" }}>{state.weightCurrent.toFixed(1)}</div>
            <div style={{ fontSize: 12, color: "#8a8a95" }}>
              kg → goal <strong style={{ color: "#7dd3fc" }}>{state.weightGoal.toFixed(1)} kg (S-Rank)</strong>
            </div>
          </div>
          <div style={{ background: "#1a1a20", borderRadius: 6, height: 10, overflow: "hidden", marginBottom: 10 }}>
            <div style={{ height: "100%", width: `${progress * 100}%`, background: "linear-gradient(90deg,#6ee7b7,#7dd3fc)", transition: "width 0.4s" }} />
          </div>
          <div style={styles.addrow}>
            <input
              style={styles.input}
              type="number"
              step="0.1"
              placeholder="log today's weight (kg)"
              value={newWeight}
              onChange={(e) => setNewWeight(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && logWeight()}
            />
            <button style={styles.btn} onClick={logWeight}>Log</button>
          </div>
          <div style={styles.log}>
            {state.weightLog.length === 0 ? (
              <div style={styles.empty}>No entries yet.</div>
            ) : (
              state.weightLog.map((w, i) => <div key={i}>[{w.date}] {w.weight.toFixed(1)} kg</div>)
            )}
          </div>
        </div>

        <div style={styles.panel}>
          <h2 style={styles.h2}>
            Today's Tasks <span style={styles.badge}>{todayStr()}</span>
          </h2>
          {state.tasks.length === 0 ? (
            <div style={styles.empty}>No tasks yet. Add your daily list below.</div>
          ) : (
            state.tasks.map((t) => (
              <TaskRow key={t.id} t={t} onToggle={() => toggleTask(t.id, false)} onRemove={() => removeTask(t.id)} />
            ))
          )}
          <div style={styles.addrow}>
            <input
              style={styles.input}
              type="text"
              placeholder="e.g. 15 push ups"
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTask()}
            />
            <button style={styles.btn} onClick={addTask}>Add</button>
          </div>
        </div>

        <button style={{ ...styles.btn, ...styles.commit }} onClick={commitDay}>
          Commit Today's Progress
        </button>

        <div style={{ ...styles.panel, marginTop: 16 }}>
          <h2 style={styles.h2}>Log</h2>
          <div style={styles.log}>
            {state.log.length === 0 ? (
              <div style={styles.empty}>Nothing yet.</div>
            ) : (
              state.log.map((l, i) => (
                <div key={i} style={{ color: l.type === "fail" ? "#ff5d5d" : "#6ee7b7" }}>
                  [{l.date}] {l.msg}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, color }) {
  return (
    <div style={styles.stat}>
      <div style={{ fontSize: 26, fontWeight: 600, color }}>{value}</div>
      <div style={{ fontSize: 10, color: "#8a8a95", textTransform: "uppercase", letterSpacing: 1, marginTop: 2 }}>{label}</div>
    </div>
  );
}

function TaskRow({ t, onToggle, onRemove, danger }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderBottom: "1px solid #2a2a32" }}>
      <input type="checkbox" checked={t.done} onChange={onToggle} style={{ width: 18, height: 18, accentColor: "#6ee7b7", cursor: "pointer", flexShrink: 0 }} />
      <label
        onClick={onToggle}
        style={{
          flex: 1,
          fontSize: 13.5,
          cursor: "pointer",
          color: t.done ? "#8a8a95" : danger ? "#ff5d5d" : "#e8e8ec",
          textDecoration: t.done ? "line-through" : "none",
        }}
      >
        {t.text}
      </label>
      {onRemove && (
        <span onClick={onRemove} style={{ color: "#8a8a95", cursor: "pointer", fontSize: 12, opacity: 0.5 }}>
          ✕
        </span>
      )}
    </div>
  );
}

const styles = {
  body: { background: "#0a0a0c", color: "#e8e8ec", fontFamily: "'SF Mono', Consolas, monospace", minHeight: "100vh", padding: 24 },
  wrap: { maxWidth: 640, margin: "0 auto" },
  h1: { fontSize: 15, letterSpacing: 2, textTransform: "uppercase", color: "#8a8a95", margin: "0 0 4px", fontWeight: 500 },
  sub: { color: "#8a8a95", fontSize: 12, marginBottom: 24 },
  statbar: { display: "flex", gap: 10, marginBottom: 20 },
  stat: { flex: 1, background: "#131317", border: "1px solid #2a2a32", borderRadius: 6, padding: 14, textAlign: "center" },
  panel: { background: "#131317", border: "1px solid #2a2a32", borderRadius: 8, padding: 18, marginBottom: 16 },
  h2: { fontSize: 12, textTransform: "uppercase", letterSpacing: 1.5, color: "#8a8a95", margin: "0 0 14px", display: "flex", justifyContent: "space-between", alignItems: "center" },
  badge: { fontSize: 10, padding: "2px 7px", borderRadius: 10, background: "#1a1a20", color: "#8a8a95" },
  addrow: { display: "flex", gap: 8, marginTop: 12 },
  input: { flex: 1, background: "#1a1a20", border: "1px solid #2a2a32", color: "#e8e8ec", padding: "9px 10px", borderRadius: 5, fontFamily: "inherit", fontSize: 13 },
  btn: { background: "#6ee7b7", color: "#0a0a0c", border: "none", padding: "9px 14px", borderRadius: 5, fontFamily: "inherit", fontWeight: 600, cursor: "pointer", fontSize: 12 },
  commit: { width: "100%", padding: 12, marginTop: 4, fontSize: 12, letterSpacing: 1, textTransform: "uppercase" },
  log: { fontSize: 11, color: "#8a8a95", maxHeight: 140, overflowY: "auto" },
  empty: { color: "#8a8a95", fontSize: 12, fontStyle: "italic" },
};
