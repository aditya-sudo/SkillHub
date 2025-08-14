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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "./components/ui/dialog";
import { Checkbox } from "./components/ui/checkbox";
import { CalendarIcon, Trash2, Plus, Import, Download } from "lucide-react";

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

function Bars({ series }) {
  const max = Math.max(1, ...series.map((s) => s.totalMinutes || 0));
  return (
    <div className="bars">
      {series.map((w) => {
        const h = Math.round(((w.totalMinutes || 0) / max) * 140);
        return (
          <div className="bar" key={w.key} title={`${w.label} • ${w.totalMinutes || 0}m`}>
            <div className="fill" style={{ height: `${h}px` }} />
            <div className="label">{w.label}</div>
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
      {slices.map((s) => {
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
  useEffect(() => { localStorage.setItem(key, String(val)); }, [key, val]);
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

// --- Import helpers ---
const sigFor = (e) => {
  const title = (e.title || "").toLowerCase().trim();
  const type = e.type || "";
  const day = new Date(e.date).toISOString().slice(0, 10);
  const mins = Number(e.timeSpentMinutes) || 0;
  return `${title}|${type}|${day}|${mins}`;
};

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

  // insights and charts
  const [weeklyGoal, setWeeklyGoal] = useLocalNumber("weeklyGoalMinutes", 300);
  const [donutRange, setDonutRange] = useState("30"); // 30|60|90
  const [chartMode, setChartMode] = useState("weekly"); // weekly|monthly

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
        title: title.trim(), type, date: date.toISOString(),
        tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
        timeSpentMinutes: Number(minutes) || 0, notes,
      };
      await api.post("/entries", payload);
      setTitle(""); setType(TYPES[0]); setDate(new Date()); setTags(""); setMinutes(30); setNotes("");
      await fetchAll();
    } catch (err) { console.error("Failed to create entry", err); }
  };

  const handleDelete = async (id) => {
    try { await api.delete(`/entries/${id}`); await fetchAll(); } catch (err) { console.error("Delete failed", err); }
  };

  // Derived for insights
  const currentWeek = stats.series?.[stats.series.length - 1] || { totalMinutes: 0 };
  const currentWeekMinutes = currentWeek.totalMinutes || 0;
  const percentToGoal = weeklyGoal > 0 ? Math.min(100, Math.round((currentWeekMinutes / weeklyGoal) * 100)) : 0;
  const streaks = computeStreaks(stats.series || [], weeklyGoal);

  // Donut breakdown by selected range
  const donutData = useMemo(() => {
    const days = parseInt(donutRange, 10) || 30;
    const now = new Date();
    const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const filtered = entries.filter((e) => new Date(e.date) >= since);
    const totals = {}; let sum = 0;
    for (const e of filtered) { const k = e.type || "Other"; const v = Number(e.timeSpentMinutes) || 0; totals[k] = (totals[k] || 0) + v; sum += v; }
    const slices = Object.entries(totals).map(([k, v]) => ({ key: k, value: v, color: TYPE_COLORS[k] || "#bdbdbd" })).sort((a, b) => b.value - a.value);
    return { slices, total: sum };
  }, [entries, donutRange]);

  // Monthly series from entries (last 12 months)
  const monthlySeries = useMemo(() => {
    const res = [];
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    const buckets = new Map();
    for (let i = 0; i < 12; i++) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2, "0")}`;
      buckets.set(key, { key, label: d.toLocaleDateString(undefined, { month: "short" }), totalMinutes: 0 });
    }
    for (const e of entries) {
      const d = new Date(e.date);
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2, "0")}`;
      if (buckets.has(key)) { const b = buckets.get(key); b.totalMinutes += Number(e.timeSpentMinutes) || 0; }
    }
    buckets.forEach((v) => res.push(v));
    return res;
  }, [entries]);

  // Build series for chart based on mode
  const weeklySeries = useMemo(() => (stats.series || []).map((w) => ({ key: w.weekStart, label: w.weekStart.slice(5), totalMinutes: w.totalMinutes || 0 })), [stats]);
  const chartSeries = chartMode === "weekly" ? weeklySeries : monthlySeries;

  // Exports
  const download = (filename, content, mime = "application/octet-stream") => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };
  const exportJSON = () => { const data = JSON.stringify(entries, null, 2); download("learn-logger-entries.json", data, "application/json"); };
  const exportCSV = () => {
    const header = ["id","title","type","date","tags","timeSpentMinutes","notes","createdAt"]; 
    const rows = entries.map(e => [e.id, e.title, e.type, e.date, (e.tags||[]).join(";"), e.timeSpentMinutes, (e.notes||"").replace(/\n/g, " "), e.createdAt]);
    const csv = [header.join(","), ...rows.map(r => r.map(v => typeof v === "string" && v.includes(",") ? `"${v.replace(/"/g, '""')}"` : v ?? "").join(","))].join("\n");
    download("learn-logger-entries.csv", csv, "text/csv");
  };

  // Import with safety: dry-run and duplicate detection
  const [importText, setImportText] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const [preview, setPreview] = useState(null); // { items:[{idx, data, sig, status, selected}] }
  const [skipExisting, setSkipExisting] = useState(true);
  const [dedupWithin, setDedupWithin] = useState(true);

  const parseAndNormalize = (raw) => {
    const arr = Array.isArray(raw) ? raw : (raw?.entries || []);
    return arr.map((e) => ({
      title: e.title || "",
      type: TYPES.includes(e.type) ? e.type : "Skill",
      date: (e.date ? new Date(e.date) : new Date()).toISOString(),
      tags: Array.isArray(e.tags) ? e.tags : String(e.tags || "").split(",").map(t => t.trim()).filter(Boolean),
      timeSpentMinutes: Number(e.timeSpentMinutes) || 0,
      notes: e.notes || "",
    }));
  };

  const makePreview = (items) => {
    const existingSet = new Set(entries.map(sigFor));
    const seen = new Set();
    let idx = 0;
    const enriched = items.map((it) => {
      const sig = sigFor(it);
      let status = "new";
      if (existingSet.has(sig)) status = "existing";
      else if (seen.has(sig)) status = "file-duplicate";
      seen.add(sig);
      const selected = (status === "new") || (!skipExisting && status === "existing") || (!dedupWithin && status === "file-duplicate");
      return { idx: idx++, data: it, sig, status, selected };
    });
    setPreview({ items: enriched });
  };

  const dryRunFromText = () => {
    setImportMsg("");
    try { const json = JSON.parse(importText); const items = parseAndNormalize(json); makePreview(items); }
    catch { setImportMsg("Invalid JSON in textarea."); setPreview(null); }
  };

  const onImportFile = async (file) => {
    if (!file) return;
    setImportMsg("");
    try { const text = await file.text(); setImportText(text); const json = JSON.parse(text); const items = parseAndNormalize(json); makePreview(items); }
    catch { setImportMsg("Invalid file content. Please provide JSON."); setPreview(null); }
  };

  const toggleSelectAll = (checked) => {
    if (!preview) return;
    setPreview({ items: preview.items.map((x) => ({ ...x, selected: !!checked })) });
  };

  const importSelected = async () => {
    if (!preview) return;
    let ok = 0, fail = 0;
    for (const it of preview.items) {
      if (!it.selected) continue;
      if (skipExisting && it.status === "existing") continue;
      if (dedupWithin && it.status === "file-duplicate") continue;
      try { await api.post("/entries", it.data); ok += 1; } catch { fail += 1; }
    }
    setImportMsg(`Imported ${ok} item(s). ${fail > 0 ? fail + ' failed.' : ''}`);
    await fetchAll();
  };

  return (
    <div className="app-root">
      <header className="app-header">
        <div className="brand"><div className="dot" /><h1>Learn Logger</h1></div>
        <div className="sub">Track what you learn, visualize your pace weekly.</div>
      </header>

      <main className="container">
        <section className="grid grid-cols-1 lg:grid-cols-[1.1fr,0.9fr] gap-6">
          <Card className="glass">
            <CardHeader><CardTitle>Add a learning entry</CardTitle></CardHeader>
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
                      <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                      <SelectContent>{TYPES.map((t) => (<SelectItem key={t} value={t}>{t}</SelectItem>))}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label>Date</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button type="button" variant="outline" className="justify-start"><CalendarIcon />{date ? formatDate(date) : "Pick a date"}</Button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-auto p-0">
                        <Calendar mode="single" selected={date} onSelect={(d) => d && setDate(d)} initialFocus />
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
                  {tags.split(",").filter(Boolean).slice(0, 3).map((t) => (<Badge key={t.trim()}>{t.trim()}</Badge>))}
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="flex flex-col gap-6">
            <Card className="glass">
              <CardHeader><CardTitle>Your pace</CardTitle></CardHeader>
              <CardContent>
                <div className="flex items-center justify-between mb-2">
                  <Tabs value={chartMode} onValueChange={setChartMode}>
                    <TabsList>
                      <TabsTrigger value="weekly">Weekly</TabsTrigger>
                      <TabsTrigger value="monthly">Monthly</TabsTrigger>
                    </TabsList>
                  </Tabs>
                  <div className="muted text-xs">{chartMode === "weekly" ? "Last 24 weeks" : "Last 12 months"}</div>
                </div>
                <Bars series={chartSeries} />
              </CardContent>
            </Card>

            <Card className="glass">
              <CardHeader><CardTitle>Insights</CardTitle></CardHeader>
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
                    <div className="metric"><div className="label">Current streak</div><div className="value">{streaks.current} wk</div></div>
                    <div className="metric"><div className="label">Best streak</div><div className="value">{streaks.best} wk</div></div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="muted text-xs">Last {donutRange} days by type</div>
                      <Tabs value={donutRange} onValueChange={setDonutRange}>
                        <TabsList>
                          <TabsTrigger value="30">30d</TabsTrigger>
                          <TabsTrigger value="60">60d</TabsTrigger>
                          <TabsTrigger value="90">90d</TabsTrigger>
                        </TabsList>
                      </Tabs>
                    </div>
                    <div className="donut-wrap">
                      <DonutChart slices={donutData.slices} total={donutData.total} />
                      <div className="legend">
                        {donutData.slices.length === 0 && (<div className="muted text-sm">No activity.</div>)}
                        {donutData.slices.map((s) => { const pct = donutData.total > 0 ? Math.round((s.value / donutData.total) * 100) : 0; return (
                          <div key={s.key} className="legend-item"><span className="dot" style={{ background: s.color }} /><span className="name">{s.key}</span><span className="spacer" /><span className="val">{s.value}m • {pct}%</span></div>
                        ); })}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button variant="outline" onClick={exportJSON}><Download /> Export JSON</Button>
                    <Button variant="outline" onClick={exportCSV}><Download /> Export CSV</Button>

                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="secondary"><Import /> Import</Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader><DialogTitle>Import entries (JSON)</DialogTitle></DialogHeader>
                        <div className="grid gap-4 max-h-[70vh] overflow-y-auto pr-1">
                          <div className="grid gap-1">
                            <Label>Paste JSON</Label>
                            <Textarea rows={6} placeholder='[{"title":"...","type":"Skill","date":"2025-08-13T00:00:00Z","tags":["js"],"timeSpentMinutes":30,"notes":"..."}]' value={importText} onChange={(e) => setImportText(e.target.value)} />
                            <div className="flex flex-wrap gap-2">
                              <Button onClick={dryRunFromText}>Dry run</Button>
                              <Button variant="outline" onClick={() => { setImportText(""); setImportMsg(""); setPreview(null); }}>Clear</Button>
                            </div>
                          </div>
                          <div className="grid gap-2">
                            <Label>Or choose a JSON file</Label>
                            <Input type="file" accept="application/json,.json" onChange={(e) => onImportFile(e.target.files?.[0])} />
                          </div>

                          <div className="grid gap-2">
                            <div className="flex items-center gap-4">
                              <label className="flex items-center gap-2"><Checkbox checked={skipExisting} onCheckedChange={(v) => { setSkipExisting(!!v); if (preview) makePreview(preview.items.map(x=>x.data)); }} /> <span className="text-sm">Skip existing duplicates</span></label>
                              <label className="flex items-center gap-2"><Checkbox checked={dedupWithin} onCheckedChange={(v) => { setDedupWithin(!!v); if (preview) makePreview(preview.items.map(x=>x.data)); }} /> <span className="text-sm">Deduplicate within file</span></label>
                            </div>
                            {preview && (
                              <div className="import-preview">
                                <div className="flex items-center justify-between mb-2">
                                  <div className="muted text-sm">{preview.items.filter(i=>i.selected).length} selected • {preview.items.length} total</div>
                                  <div className="flex gap-2">
                                    <Button variant="outline" onClick={() => toggleSelectAll(true)}>Select all</Button>
                                    <Button variant="outline" onClick={() => toggleSelectAll(false)}>Clear selection</Button>
                                  </div>
                                </div>
                                <div className="overflow-x-auto">
                                  <Table>
                                    <TableHeader>
                                      <TableRow>
                                        <TableHead></TableHead>
                                        <TableHead>Title</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Type</TableHead>
                                        <TableHead>Minutes</TableHead>
                                        <TableHead>Status</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {preview.items.map((it) => (
                                        <TableRow key={it.idx}>
                                          <TableCell><Checkbox checked={!!it.selected} onCheckedChange={(v) => setPreview({ items: preview.items.map(x => x.idx === it.idx ? { ...x, selected: !!v } : x) })} /></TableCell>
                                          <TableCell>{it.data.title}</TableCell>
                                          <TableCell>{formatDate(it.data.date)}</TableCell>
                                          <TableCell><Badge variant="secondary">{it.data.type}</Badge></TableCell>
                                          <TableCell>{it.data.timeSpentMinutes}</TableCell>
                                          <TableCell>
                                            {it.status === 'new' && <Badge>New</Badge>}
                                            {it.status === 'existing' && <Badge variant="outline">Existing duplicate</Badge>}
                                            {it.status === 'file-duplicate' && <Badge variant="destructive">File duplicate</Badge>}
                                          </TableCell>
                                        </TableRow>
                                      ))}
                                    </TableBody>
                                  </Table>
                                </div>
                                <div className="flex items-center justify-between mt-3">
                                  <div className="muted text-xs">Tip: Duplicates are detected by same title (case-insensitive), type, day and minutes.</div>
                                  <Button onClick={importSelected}>Import selected</Button>
                                </div>
                              </div>
                            )}
                          </div>

                          {importMsg && <div className="muted text-sm">{importMsg}</div>}
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="mt-8">
          <Card className="glass">
            <CardHeader><CardTitle>Recent entries</CardTitle></CardHeader>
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
                          <div className="flex gap-1 flex-wrap">{(e.tags || []).map((t) => (<Badge key={t} variant="outline">{t}</Badge>))}</div>
                        </TableCell>
                        <TableCell className="text-right"><Button variant="ghost" size="icon" aria-label="Delete" title="Delete" onClick={() => handleDelete(e.id)}><Trash2 /></Button></TableCell>
                      </TableRow>
                    ))}
                    {entries.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6}><div className="muted">No entries yet. Add your first above.</div></TableCell>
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