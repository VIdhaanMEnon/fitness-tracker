import { redis, STATE_KEY } from "../../../lib/redis";
import { NextResponse } from "next/server";

const DEFAULT_TASKS = [
  "10 push-ups, proper form",
  "15 min martial arts drilling / shadow work",
  "20 min active recall / memory palace drilling",
  "Read 20 pages",
  "1 focused hour on SMDS / hackathon docs",
  "No Sprite / sugary drinks, full day",
  "Skincare routine, AM + PM",
  "Journal — log one dated memory",
  "Hit protein target (log it)",
  "Lights out by 11 PM, no phone in bed",
];

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

function defaultState() {
  return {
    level: 0,
    points: 0,
    streak: 0,
    tasks: DEFAULT_TASKS.map((t) => ({ id: uid(), text: t, done: false })),
    penalties: [],
    lastCommitDate: null,
    log: [],
    weightStart: 89.2,
    weightGoal: 81.0,
    weightCurrent: 89.2,
    weightLog: [],
  };
}

export async function GET() {
  try {
    const existing = await redis.get(STATE_KEY);
    if (existing) {
      return NextResponse.json(existing);
    }
    const fresh = defaultState();
    await redis.set(STATE_KEY, fresh);
    return NextResponse.json(fresh);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json();
    await redis.set(STATE_KEY, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
