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
import { CalendarIcon, Trash2, Plus } from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const TYPES = ["Skill", "Tool", "Library", "Framework", "Concept", "Project"];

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

  const api = useMemo(() => {
    const inst = axios.create({ baseURL: API });
    return inst;
  }, []);

  const fetchAll = async () => {
    try {
      const [e, s] = await Promise.all([
        api.get("/entries"),
        api.get("/entries/weekly-stats", { params: { weeks: 12 } }),
      ]);
      setEntries(e.data || []);
      setStats(s.data || { series: [], maxMinutes: 0 });
    } catch (err) {
      console.error("Failed to load data", err);
    }
  };

  useEffect(() => {
    fetchAll();
    // ping hello for sanity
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

          <Card className="glass">
            <CardHeader>
              <CardTitle>Your weekly pace</CardTitle>
            </CardHeader>
            <CardContent>
              <WeeklyBars data={stats} />
              <div className="muted text-sm mt-3">Bars show total minutes per week (last 12 weeks).</div>
            </CardContent>
          </Card>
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