import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./App.css";

import { Card, CardContent, CardHeader, CardTitle } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import { Button } from "./components/ui/button";
import { Label } from "./components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "./components/ui/popover";
import { Calendar } from "./components/ui/calendar";
import { Badge } from "./components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./components/ui/table";
import { Progress } from "./components/ui/progress";
import { CalendarIcon, Trash2, Plus } from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const TYPES = ["Skill", "Tool", "Library", "Framework", "Concept", "Project"];
const TYPE_COLORS = {
  Skill: "#6ee7cf",
  Tool: "#ffd580",
  Library: "#93c5fd",
  Framework: "#c4b5fd",
  Concept: "#fca5a5",
  Project: "#86efac",
};

function formatDate(d) {
  const dt = typeof d === "string" ? new Date(d) : d;
  return dt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

function WeeklyBars({ data }) {
  const max = Math.max(1, data.maxMinutes || 1);
  return (
    <div className="weekly-bars">
      {data.series?.map((w) => {
        const h = Math.round((w.totalMinutes / max) * 140);
        return (
          <div className="bar" key={w.weekStart} title={`${w.weekStart} • ${w.totalMinutes}m`}>
            <div className="fill" style={{ height: `${h}px` }} />
            <div className="label">{w.weekStart.slice(5)}</div>
          </div>
        );
      })}
    </div>
  );
}

function DonutChart({ slices, total }) {
  const R = 54;
  const C = 2 * Math.PI * R;
  let off = 0;
  return (
    <svg width={140} height={140} viewBox="0 0 140 140" className="donut">
      <circle cx={70} cy={70} r={R} stroke="#2a2d33" strokeWidth={14} fill="none" />
      {slices.map((s, idx) => {
        const p = total > 0 ? s.value / total : 0;
        const len = p * C;
        const el = (
          <circle
            key={s.key}
            cx={70}
            cy={70}
            r={R}
            stroke={s.color}
            strokeWidth={14}
            fill="none"
            strokeDasharray={`${len} ${C - len}`}
            strokeDashoffset={-off}
            style={{ transition: "stroke-dashoffset 400ms ease" }}
            strokeLinecap="butt"
          />
        );
        off += len;
        return el;
      })}
      <text x={70} y={70} textAnchor="middle" dominantBaseline="middle" className="donut-center">
        {total}m
      </text>
    </svg>
  );
}

function useLocalNumber(key, defVal) {
  const [val, setVal] = useState(() => {
    const raw = localStorage.getItem(key);
    const num = raw ? parseInt(raw, 10) : defVal;
    return Number.isFinite(num) ? num : defVal;
  });
  useEffect(() => {
    localStorage.setItem(key, String(val));
  }, [key, val]);
  return [val, setVal];
}

function computeStreaks(series, goal) {
  if (!Array.isArray(series) || series.length === 0 || !goal) return { current: 0, best: 0 };
  let current = 0;
  for (let i = series.length - 1; i >= 0; i--) {
    if ((series[i]?.totalMinutes || 0) >= goal) current += 1; else break;
  }
  let best = 0, run = 0;
  for (let i = 0; i < series.length; i++) {
    if ((series[i]?.totalMinutes || 0) >= goal) { run += 1; best = Math.max(best, run); } else { run = 0; }
  }
  return { current, best };
}

function App() {
  const [entries, setEntries] = useState([]);
  const [stats, setStats] = useState({ series: [], maxMinutes: 0 });

  // form state
  const [title, setTitle] = useState("");
  const [type, setType] = useState(TYPES[0]);
  const [date, setDate] = useState(new Date());
  const [tags, setTags] = useState("");
  const [minutes, setMinutes] = useState(30);
  const [notes, setNotes] = useState("");

  // insights
  const [weeklyGoal, setWeeklyGoal] = useLocalNumber("weeklyGoalMinutes", 300);

  const api = useMemo(() => axios.create({ baseURL: API }), []);

  const fetchAll = async () => {
    try {
      const [e, s] = await Promise.all([
        api.get("/entries"),
        api.get("/entries/weekly-stats", { params: { weeks: 24 } }),
      ]);
      setEntries(e.data || []);
      setStats(s.data || { series: [], maxMinutes: 0 });
    } catch (err) {
      console.error("Failed to load data", err);
    }
  };

  useEffect(() => {
    fetchAll();
    api.get("/").catch(() => {});
    // eslint-disable-next-line
  }, []);

  const handleCreate = async (ev) => {
    ev.preventDefault();
    if (!title.trim()) return;
    try {
      const payload = {
        title: title.trim(),
        type,
        date: date.toISOString(),
        tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
        timeSpentMinutes: Number(minutes) || 0,
        notes,
      };
      await api.post("/entries", payload);
      setTitle("");
      setType(TYPES[0]);
      setDate(new Date());
      setTags("");
      setMinutes(30);
      setNotes("");
      await fetchAll();
    } catch (err) {
      console.error("Failed to create entry", err);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/entries/${id}`);
      await fetchAll();
    } catch (err) {
      console.error("Delete failed", err);
    }
  };

  // Derived for insights
  const currentWeek = stats.series?.[stats.series.length - 1] || { totalMinutes: 0 };
  const currentWeekMinutes = currentWeek.totalMinutes || 0;
  const percentToGoal = weeklyGoal > 0 ? Math.min(100, Math.round((currentWeekMinutes / weeklyGoal) * 100)) : 0;
  const streaks = computeStreaks(stats.series || [], weeklyGoal);

  const last30 = useMemo(() => {
    const now = new Date();
    const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const filtered = entries.filter((e) => new Date(e.date) >= since);
    const totals = {};
    let sum = 0;
    for (const e of filtered) {
      const k = e.type || "Other";
      const v = Number(e.timeSpentMinutes) || 0;
      totals[k] = (totals[k] || 0) + v;
      sum += v;
    }
    const slices = Object.entries(totals).map(([k, v]) => ({ key: k, value: v, color: TYPE_COLORS[k] || "#bdbdbd" }));
    // Sort by value desc for consistent ring
    slices.sort((a, b) => b.value - a.value);
    return { slices, total: sum };
  }, [entries]);

  return (
    <div className="app-root">
      <header className="app-header">
        <div className="brand">
          <div className="dot" />
          <h1>Learn Logger</h1>
        </div>
        <div className="sub">Track what you learn, visualize your pace weekly.</div>
      </header>

      <main className="container">
        <section className="grid grid-cols-1 lg:grid-cols-[1.1fr,0.9fr] gap-6">
          <Card className="glass">
            <CardHeader>
              <CardTitle>Add a learning entry</CardTitle>
            </CardHeader>
            <CardContent>
              <form className="grid gap-4" onSubmit={handleCreate}>
                <div className="grid gap-2">
                  <Label htmlFor="title">Title</Label>
                  <Input id="title" placeholder="e.g. Promises in JS" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="grid gap-2">
                    <Label>Type</Label>
                    <Select value={type} onValueChange={setType}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        {TYPES.map((t) => (
                          <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-2">
                    <Label>Date</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button type="button" variant="outline" className="justify-start">
                          <CalendarIcon />
                          {date ? formatDate(date) : "Pick a date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-auto p-0">
                        <Calendar
                          mode="single"
                          selected={date}
                          onSelect={(d) => d && setDate(d)}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>

                  <div className="grid gap-2">
                    <Label>Time (minutes)</Label>
                    <Input type="number" min={0} value={minutes} onChange={(e) => setMinutes(clamp(parseInt(e.target.value || "0", 10), 0, 100000))} />
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label>Tags (comma separated)</Label>
                  <Input placeholder="e.g. javascript, async" value={tags} onChange={(e) => setTags(e.target.value)} />
                </div>

                <div className="grid gap-2">
                  <Label>Notes</Label>
                  <Textarea rows={4} placeholder="What did you learn or build?" value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>

                <div className="flex items-center gap-3">
                  <Button type="submit"><Plus /> Add Entry</Button>
                  {tags.split(",").filter(Boolean).slice(0, 3).map((t) => (
                    <Badge key={t.trim()}>{t.trim()}</Badge>
                  ))}
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="flex flex-col gap-6">
            <Card className="glass">
              <CardHeader>
                <CardTitle>Your weekly pace</CardTitle>
              </CardHeader>
              <CardContent>
                <WeeklyBars data={stats} />
                <div className="muted text-sm mt-3">Bars show total minutes per week (last 24 weeks).</div>
              </CardContent>
            </Card>

            <Card className="glass">
              <CardHeader>
                <CardTitle>Insights</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-6">
                  <div className="grid gap-2">
                    <div className="flex items-end justify-between gap-4">
                      <div>
                        <div className="muted text-xs">Weekly goal</div>
                        <div className="text-lg font-semibold">{weeklyGoal} minutes</div>
                      </div>
                      <div className="w-36 grid gap-1 justify-items-end">
                        <Label htmlFor="goal" className="text-xs">Set goal</Label>
                        <Input id="goal" type="number" min={0} value={weeklyGoal} onChange={(e) => setWeeklyGoal(clamp(parseInt(e.target.value || "0", 10), 0, 100000))} />
                      </div>
                    </div>
                    <Progress value={percentToGoal} />
                    <div className="muted text-xs">This week: {currentWeekMinutes}m • {percentToGoal}% of goal</div>
                  </div>

                  <div className="insight-metrics">
                    <div className="metric">
                      <div className="label">Current streak</div>
                      <div className="value">{streaks.current} wk</div>
                    </div>
                    <div className="metric">
                      <div className="label">Best streak</div>
                      <div className="value">{streaks.best} wk</div>
                    </div>
                  </div>

                  <div className="donut-wrap">
                    <DonutChart slices={last30.slices} total={last30.total} />
                    <div className="legend">
                      <div className="muted text-xs mb-2">Last 30 days by type</div>
                      {last30.slices.length === 0 && (
                        <div className="muted text-sm">No activity in the last 30 days.</div>
                      )}
                      {last30.slices.map((s) => {
                        const pct = last30.total > 0 ? Math.round((s.value / last30.total) * 100) : 0;
                        return (
                          <div key={s.key} className="legend-item">
                            <span className="dot" style={{ background: s.color }} />
                            <span className="name">{s.key}</span>
                            <span className="spacer" />
                            <span className="val">{s.value}m • {pct}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="mt-8">
          <Card className="glass">
            <CardHeader>
              <CardTitle>Recent entries</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Minutes</TableHead>
                      <TableHead>Tags</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {entries.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell>{formatDate(e.date)}</TableCell>
                        <TableCell>{e.title}</TableCell>
                        <TableCell><Badge variant="secondary">{e.type}</Badge></TableCell>
                        <TableCell>{e.timeSpentMinutes}</TableCell>
                        <TableCell>
                          <div className="flex gap-1 flex-wrap">
                            {(e.tags || []).map((t) => (
                              <Badge key={t} variant="outline">{t}</Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon" aria-label="Delete" title="Delete" onClick={() => handleDelete(e.id)}>
                            <Trash2 />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {entries.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6}>
                          <div className="muted">No entries yet. Add your first above.</div>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="footer">Made for your personal learning journal.</footer>
    </div>
  );
}

export default App;