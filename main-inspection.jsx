import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  BrainCircuit,
  CalendarDays,
  ClipboardList,
  Timer,
  Settings,
  Search,
  Bell,
  Plus,
  Upload,
  ArrowUpRight,
  BookOpen,
  Target,
  Sparkles,
  CheckCircle2,
  Clock3,
  Flame,
  FileText,
  ChevronRight,
  Send,
  Trash2,
  Menu,
  X,
  GraduationCap,
  Lightbulb,
  ChartNoAxesCombined,
  Command,
  Paperclip,
} from "lucide-react";
import "./style.css";

const seedTasks = [];
const seedEvents = [];
const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
function App() {
  const [page, setPage] = useState("Overview"),
    [mobile, setMobile] = useState(false),
    [tasks, setTasks] = useState(() => read("ciq_tasks", seedTasks)),
    [events] = useState(seedEvents),
    [notes, setNotes] = useState(() => read("ciq_notes", [])),
    [material, setMaterial] = useState(() => read("ciq_material", "")),
    [fileName, setFileName] = useState(() =>
      read("ciq_filename", "No material uploaded yet"),
    ),
    [documents, setDocuments] = useState(() => read("ciq_documents", [])),
    [question, setQuestion] = useState(""),
    [answer, setAnswer] = useState(""),
    [busy, setBusy] = useState(false),
    [chat, setChat] = useState([]),
    [newTask, setNewTask] = useState(""),
    [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10)),
    [focus, setFocus] = useState(25),
    [running, setRunning] = useState(false),
    [seconds, setSeconds] = useState(1500),
    [quiz, setQuiz] = useState([]),
    [score, setScore] = useState(null),
    [activeQ, setActiveQ] = useState(0),
    [selected, setSelected] = useState({}),
    [search, setSearch] = useState(""),
    [syncing, setSyncing] = useState(false),
    [syncMessage, setSyncMessage] = useState("");
  useEffect(
    () => localStorage.setItem("ciq_tasks", JSON.stringify(tasks)),
    [tasks],
  );
  useEffect(
    () => localStorage.setItem("ciq_notes", JSON.stringify(notes)),
    [notes],
  );
  useEffect(() => {
    localStorage.setItem("ciq_material", JSON.stringify(material));
    localStorage.setItem("ciq_filename", JSON.stringify(fileName));
    localStorage.setItem("ciq_documents", JSON.stringify(documents));
  }, [material, fileName, documents]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(
      () =>
        setSeconds((s) => {
          if (s <= 1) {
            setRunning(false);
            return 0;
          }
          return s - 1;
        }),
      1000,
    );
    return () => clearInterval(t);
  }, [running]);
  const done = tasks.filter((t) => t.done).length,
    progress = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const askAI = async (prompt, mode = "chat") => {
    setBusy(true);
    setAnswer("");
    try {
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, material, documents, tasks, mode }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "AI service unavailable");
      setAnswer(d.text || "No response returned.");
    } catch (e) {
      setAnswer(
        "AI connection issue: " +
          e.message +
          "\n\nCheck that the project is deployed with GEMINI_API_KEY configured. Your uploaded files remain saved in this browser.",
      );
    } finally {
      setBusy(false);
    }
  };
  const syncSemester = async () => {
    setSyncing(true);
    setSyncMessage("Reading your documents for dates and deadlines…");
    try {
      const prompt =
        'Extract all explicit upcoming exams, quizzes, assignment deadlines, project milestones and scheduled classes from the uploaded documents. Return JSON only with shape {"items":[{"title":"...","course":"...","date":"YYYY-MM-DD","type":"Exam|Quiz|Assignment|Class|Other","details":"..."}],"uncertain":[]}. Include only dates explicitly supported by documents. If year is unclear, put the item in uncertain instead of guessing.';
      const r = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          material,
          documents,
          tasks,
          mode: "extract",
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "AI sync failed");
      const raw = d.text.match(/\{[\s\S]*\}/);
      if (!raw)
        throw new Error(
          "The AI did not return structured dates. Try a more specific document.",
        );
      const data = JSON.parse(raw[0]);
      const items = (data.items || []).filter((x) =>
        /^\d{4}-\d{2}-\d{2}$/.test(x.date || ""),
      );
      setTasks((prev) => [
        ...prev,
        ...items
          .filter(
            (x) => !prev.some((t) => t.title === x.title && t.date === x.date),
          )
          .map((x) => ({
            id: Date.now() + Math.random(),
            title: x.title,
            course: x.course || "Course not specified",
            date: x.date,
            type: x.type || "Academic event",
            details: x.details || "",
            done: false,
          })),
      ]);
      setSyncMessage(
        `Added ${items.length} dated items to your planner. ${data.uncertain?.length ? data.uncertain.length + " items need date clarification." : ""}`,
      );
    } catch (e) {
      setSyncMessage("Could not sync: " + e.message);
    } finally {
      setSyncing(false);
    }
  };
  const upload = async (files) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    for (const f of list) {
      let text = "";
      try {
        if (
          f.type === "application/pdf" ||
          f.name.toLowerCase().endsWith(".pdf")
        ) {
          const pdfjs =
            await import("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs");
          pdfjs.GlobalWorkerOptions.workerSrc =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs";
          const pdf = await pdfjs.getDocument({ data: await f.arrayBuffer() })
            .promise;
          for (let i = 1; i <= Math.min(pdf.numPages, 60); i++) {
            const page = await pdf.getPage(i),
              c = await page.getTextContent();
            text += c.items.map((x) => x.str).join(" ") + "\n";
          }
        } else if (f.name.toLowerCase().endsWith(".docx")) {
          const mammoth = await import("mammoth");
          const out = await mammoth.extractRawText({
            arrayBuffer: await f.arrayBuffer(),
          });
          text = out.value;
        } else if (/\.(xlsx|xls|csv)$/i.test(f.name)) {
          const XLSX = await import("xlsx");
          const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
          text = wb.SheetNames.map(
            (n) => "SHEET: " + n + "\n" + XLSX.utils.sheet_to_csv(wb.Sheets[n]),
          ).join("\n");
        } else {
          text = await f.text();
        }
        if (!text.trim()) throw new Error("No readable text found");
        const doc = {
          id: Date.now() + Math.random(),
          name: f.name,
          type: f.name.split(".").pop().toUpperCase(),
          chars: text.length,
          content: text.slice(0, 70000),
          added: new Date().toISOString(),
        };
        setDocuments((prev) => [...prev, doc]);
        setMaterial(
          (prev) =>
            (prev ? prev + "\n\n" : "") +
            "\n===== " +
            f.name +
            " =====\n" +
            text.slice(0, 70000),
        );
        setFileName(f.name);
      } catch (e) {
        setDocuments((prev) => [
          ...prev,
          {
            id: Date.now() + Math.random(),
            name: f.name,
            type: "UNREADABLE",
            chars: 0,
            content: "Could not extract text: " + e.message,
          },
        ]);
      }
    }
  };
  const generateQuiz = async () => {
    await askAI(
      "Create 5 multiple-choice questions from the uploaded material. Return ONLY valid JSON array with objects {question,options:[4 strings],answer:0-based index,explanation}.",
      "quiz",
    );
  };
  const parsedQuiz = () => {
    try {
      const m = answer.match(/\[[\s\S]*\]/);
      return m ? JSON.parse(m[0]) : [];
    } catch {
      return [];
    }
  };
  useEffect(() => {
    if (answer && page === "AI Quiz Lab") {
      const q = parsedQuiz();
      if (q.length) setQuiz(q);
    }
  }, [answer]);
  const addTask = () => {
    if (!newTask.trim()) return;
    setTasks([
      ...tasks,
      {
        id: Date.now(),
        title: newTask.trim(),
        course: "Personal",
        date: newDate,
        type: "Task",
        done: false,
      },
    ]);
    setNewTask("");
  };
  const nav = [
    ["Overview", LayoutDashboard],
    ["Study Brain", BrainCircuit],
    ["My Planner", CalendarDays],
    ["Assignment Studio", FileText],
    ["AI Quiz Lab", ClipboardList],
    ["Focus Room", Timer],
  ];
  const filtered = tasks.filter((t) =>
    (t.title + " " + t.course).toLowerCase().includes(search.toLowerCase()),
  );
  const fmt = (n) =>
    String(Math.floor(n / 60)).padStart(2, "0") +
    ":" +
    String(n % 60).padStart(2, "0");
  return (
    <div className="app">
      <aside className={"sidebar " + (mobile ? "show" : "")}>
        <div className="brand">
          <div className="brandmark">
            <GraduationCap size={22} />
          </div>
          <div>
            <b>
              CAMPUS<span>IQ</span>
            </b>
            <small>YOUR CAMPUS, UPGRADED</small>
          </div>
          <button className="mobile-close" onClick={() => setMobile(false)}>
            <X />
          </button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>
          {nav.map(([n, I]) => (
            <button
              key={n}
              className={page === n ? "active" : ""}
              onClick={() => {
                setPage(n);
                setMobile(false);
              }}
            >
              <I size={18} />
              <span>{n}</span>
              {n === "AI Quiz Lab" && <em>NEW</em>}
            </button>
          ))}
        </nav>
        <div className="side-bottom">
          <div className="upgrade">
            <div className="spark">
              <Sparkles size={17} />
            </div>
            <b>Make every hour count.</b>
            <p>Your academic command centre is ready.</p>
            <button onClick={() => setPage("Study Brain")}>
              Explore AI tools <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="profile">
            <div className="avatar">MI</div>
            <div>
              <b>Student Workspace</b>
              <small>Personal account</small>
            </div>
            <Settings size={17} />
          </div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <button className="hamb" onClick={() => setMobile(true)}>
            <Menu />
          </button>
          <div className="crumb">
            Workspace <span>/</span> <b>{page}</b>
          </div>
          <div className="top-actions">
            <div className="date-pill">
              <CalendarDays size={15} />{" "}
              {new Date().toLocaleDateString(undefined, {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
            </div>
            <button className="icon-btn" title="Notifications">
              <Bell size={18} />
              <i />
            </button>
            <div className="avatar small">MI</div>
          </div>
        </header>
        <div className="content">
          {page === "Overview" && (
            <>
              <div className="welcome">
                <div>
                  <div className="eyebrow">
                    <Sparkles size={14} /> YOUR AI CAMPUS COMPANION
                  </div>
                  <h1>
                    Make today <span>count.</span>
                  </h1>
                  <p>
                    Your academic life, organized in one intelligent workspace.
                  </p>
                </div>
                <button
                  className="primary"
                  onClick={() => setPage("Study Brain")}
                >
                  <Sparkles size={16} /> Ask your AI copilot
                </button>
              </div>
              <div className="hero">
                <div className="hero-copy">
                  <div className="hero-tag">
                    <span /> YOUR PERSONAL STUDY COMMAND CENTRE
                  </div>
                  <h2>
                    Less chaos.
                    <br />
                    <i>More clarity.</i>
                  </h2>
                  <p>
                    Turn your lectures, deadlines and goals into a plan you can
                    actually follow.
                  </p>
                  <button onClick={() => setPage("My Planner")}>
                    Build my study plan <ArrowUpRight size={16} />
                  </button>
                </div>
                <div className="hero-art">
                  <div className="orbit o1"></div>
                  <div className="orbit o2"></div>
                  <div className="orb-core">
                    <BrainCircuit size={54} />
                  </div>
                  <div className="float-card fc1">
                    <CheckCircle2 size={16} /> Plan synced <b>+1 task</b>
                  </div>
                  <div className="float-card fc2">
                    <Flame size={16} /> Study streak <b>4 days</b>
                  </div>
                  <div className="mini-bars">
                    <span />
                    <span />
                    <span />
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
                <div className="hero-glow" />
              </div>
              <div className="stats">
                <div className="stat">
                  <div className="stat-icon purple">
                    <ClipboardList size={18} />
                  </div>
                  <div>
                    <small>TASKS COMPLETED</small>
                    <strong>
                      {done}
                      <span> / {tasks.length}</span>
                    </strong>
                    <p>{progress}% of your task list</p>
                  </div>
                  <div className="ring" style={{ "--p": progress + "%" }}>
                    <b>{progress}%</b>
                  </div>
                </div>
                <div className="stat">
                  <div className="stat-icon blue">
                    <BookOpen size={18} />
                  </div>
                  <div>
                    <small>STUDY MATERIAL</small>
                    <strong>
                      {material ? 1 : 0}
                      <span> file</span>
                    </strong>
                    <p>{material ? fileName : "Upload your first lecture"}</p>
                  </div>
                </div>
                <div className="stat">
                  <div className="stat-icon orange">
                    <Flame size={18} />
                  </div>
                  <div>
                    <small>FOCUS SESSION</small>
                    <strong>
                      25<span> min</span>
                    </strong>
                    <p>One focused session at a time</p>
                  </div>
                </div>
              </div>
              <div className="dash-grid">
                <section className="panel tasks-panel">
                  <div className="panel-head">
                    <div>
                      <h3>Priority tasks</h3>
                      <p>Keep your next steps in sight.</p>
                    </div>
                    <button
                      className="text-btn"
                      onClick={() => setPage("My Planner")}
                    >
                      View planner <ChevronRight size={15} />
                    </button>
                  </div>
                  {tasks.slice(0, 4).map((t) => (
                    <div className="task-row" key={t.id}>
                      <button
                        className={"check " + (t.done ? "checked" : "")}
                        onClick={() =>
                          setTasks(
                            tasks.map((x) =>
                              x.id === t.id ? { ...x, done: !x.done } : x,
                            ),
                          )
                        }
                      >
                        {t.done && <CheckCircle2 size={15} />}
                      </button>
                      <div className="task-info">
                        <b className={t.done ? "strike" : ""}>{t.title}</b>
                        <small>
                          {t.course} · {t.type}
                        </small>
                      </div>
                      <span className="task-date">{t.date.slice(5)}</span>
                    </div>
                  ))}
                  {!tasks.length && (
                    <div className="empty">
                      No tasks yet. Add one in your planner.
                    </div>
                  )}
                </section>
                <section className="panel today-panel">
                  <div className="panel-head">
                    <div>
                      <h3>Today's flow</h3>
                      <p>A little structure goes a long way.</p>
                    </div>
                    <span className="live-dot">TODAY</span>
                  </div>
                  {tasks
                    .filter((t) => !t.done)
                    .sort((a, b) => a.date.localeCompare(b.date))
                    .slice(0, 4)
                    .map((t) => (
                      <div className="event-row" key={t.id}>
                        <div className="event-time">{t.date.slice(5)}</div>
                        <div className={"event-line lecture"}></div>
                        <div className="event-info">
                          <b>{t.title}</b>
                          <small>
                            {t.course} · {t.type}
                          </small>
                        </div>
                      </div>
                    ))}
                  {!tasks.some((t) => !t.done) && (
                    <div className="empty">
                      Upload your timetable and date sheet, then extract your
                      deadlines to see upcoming events here.
                    </div>
                  )}
                  <button
                    className="wide-ghost"
                    onClick={() => setPage("Focus Room")}
                  >
                    Start a focus session <ArrowUpRight size={15} />
                  </button>
                </section>
              </div>
              <div className="bottom-tip">
                <div className="tip-icon">
                  <Lightbulb size={19} />
                </div>
                <div>
                  <b>A smarter way to study</b>
                  <p>
                    Upload your course notes in Study Brain. Ask questions,
                    simplify concepts and turn material into practice quizzes.
                  </p>
                </div>
                <button onClick={() => setPage("Study Brain")}>
                  Try it now <ArrowUpRight size={15} />
                </button>
              </div>
            </>
          )}
          {page === "Study Brain" && (
            <>
              <div className="page-title">
                <div>
                  <div className="eyebrow">
                    <BrainCircuit size={14} /> YOUR PERSONAL KNOWLEDGE ENGINE
                  </div>
                  <h1>
                    Study <span>Brain.</span>
                  </h1>
                  <p>
                    Upload course material. Ask better questions. Understand
                    faster.
                  </p>
                </div>
              </div>
              <div className="study-layout">
                <section className="panel upload-panel">
                  <div className="panel-head">
                    <div>
                      <h3>Knowledge source</h3>
                      <p>Your answers are grounded in your uploaded notes.</p>
                    </div>
                    <span className="secure">
                      <CheckCircle2 size={13} /> LOCAL WORKSPACE
                    </span>
                  </div>
                  <label className="dropzone">
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.txt,.md,.docx,.xlsx,.xls,.csv"
                      onChange={(e) => upload(e.target.files)}
                    />
                    <div className="upload-icon">
                      <Upload size={23} />
                    </div>
                    <b>Upload your whole semester in one go</b>
                    <small>
                      Timetables, date sheets, assignments, quizzes, notes ·
                      PDF, DOCX, XLSX, CSV, TXT
                    </small>
                    <span className="browse">Choose multiple files</span>
                  </label>
                  <div className="file-chip">
                    <FileText size={17} />
                    <div>
                      <b>{documents.length} documents in your semester vault</b>
                      <small>
                        {material
                          ? material.length.toLocaleString() +
                            " characters indexed"
                          : "Upload timetable, datesheet and course material"}
                      </small>
                    </div>
                    {documents.length > 0 && (
                      <CheckCircle2 className="success" size={17} />
                    )}
                  </div>
                  {documents.map((d) => (
                    <div className="file-chip" key={d.id}>
                      <FileText size={16} />
                      <div>
                        <b>{d.name}</b>
                        <small>
                          {d.type} · {d.chars.toLocaleString()} characters
                        </small>
                      </div>
                      <button
                        className="delete"
                        onClick={() => {
                          setDocuments((ds) => ds.filter((x) => x.id !== d.id));
                          setMaterial((m) =>
                            m.replace(
                              "===== " + d.name + " =====",
                              "[Removed " + d.name + "]",
                            ),
                          );
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                  <label className="field-label">
                    Or paste your lecture notes
                  </label>
                  <textarea
                    className="material-box"
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                    placeholder="Paste lecture notes, textbook excerpts or course material here..."
                  />
                  <button
                    className="primary full"
                    onClick={() => {
                      localStorage.setItem(
                        "ciq_material",
                        JSON.stringify(material),
                      );
                      setAnswer(
                        "Your material is ready. Ask me anything about it.",
                      );
                    }}
                  >
                    <BookOpen size={16} /> Save knowledge source
                  </button>
                  <button
                    className="secondary full"
                    disabled={!material || syncing}
                    onClick={syncSemester}
                  >
                    <Sparkles size={16} />{" "}
                    {syncing
                      ? "Analyzing documents…"
                      : "Extract dates & deadlines into planner"}
                  </button>
                  {syncMessage && (
                    <div className="planner-hint">{syncMessage}</div>
                  )}
                </section>
                <section className="panel copilot-panel">
                  <div className="copilot-head">
                    <div className="ai-avatar">
                      <BrainCircuit size={20} />
                    </div>
                    <div>
                      <h3>Study Copilot</h3>
                      <p>
                        <span className="online-dot" /> Ready to help you
                        understand
                      </p>
                    </div>
                    <span className="model-pill">AI ASSISTANT</span>
                  </div>
                  <div className="chat-area">
                    <div className="assistant-msg">
                      <div className="msg-avatar">
                        <Sparkles size={15} />
                      </div>
                      <div>
                        <b>Hey there! 👋</b>
                        <p>
                          I'm your Study Copilot. Upload your timetable, date
                          sheet, assignments and lecture files. I can answer
                          questions across your semester, plan your week,
                          explain lectures and help draft assignments or
                          practice quizzes.
                        </p>
                        <small>Try one of these:</small>
                        <div className="suggestions">
                          <button
                            onClick={() =>
                              setQuestion(
                                "Summarize the key concepts in my notes.",
                              )
                            }
                          >
                            Summarize my notes
                          </button>
                          <button
                            onClick={() =>
                              setQuestion("Explain the hardest concept simply.")
                            }
                          >
                            Explain a difficult concept
                          </button>
                          <button
                            onClick={() =>
                              setQuestion(
                                "Look across my uploaded timetable, datesheet and tasks. Tell me what I have tomorrow and what needs attention first.",
                              )
                            }
                          >
                            What do I have tomorrow?
                          </button>
                          <button
                            onClick={() =>
                              setQuestion(
                                "Create a revision checklist from my notes.",
                              )
                            }
                          >
                            Make revision checklist
                          </button>
                          <button
                            onClick={() =>
                              setQuestion(
                                "Help me write an assignment using the uploaded brief. First extract every requirement, then create a structured draft with sources to verify.",
                              )
                            }
                          >
                            Help write an assignment
                          </button>
                          <button
                            onClick={() =>
                              setQuestion(
                                "Create a practice quiz from my uploaded course materials, with answers and explanations.",
                              )
                            }
                          >
                            Create a practice quiz
                          </button>
                        </div>
                      </div>
                    </div>
                    {chat.map((m, i) => (
                      <React.Fragment key={i}>
                        <div className="user-msg">{m.q}</div>
                        <div className="assistant-msg">
                          <div className="msg-avatar">
                            <Sparkles size={15} />
                          </div>
                          <div>
                            <p>{m.a}</p>
                          </div>
                        </div>
                      </React.Fragment>
                    ))}
                    {busy && (
                      <div className="thinking">
                        <span />
                        <span />
                        <span /> Thinking through your material…
                      </div>
                    )}
                    {answer && page === "Study Brain" && (
                      <div className="answer-box">
                        <div className="answer-label">
                          <Sparkles size={14} /> COPILOT RESPONSE
                        </div>
                        <p>{answer}</p>
                      </div>
                    )}
                  </div>
                  <div className="chat-input">
                    <textarea
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="Ask anything about your course material..."
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          if (question.trim()) {
                            const q = question;
                            setChat([...chat, { q, a: "Thinking..." }]);
                            askAI(q);
                            setQuestion("");
                          }
                        }
                      }}
                    />
                    <button
                      disabled={busy || !question.trim()}
                      onClick={() => {
                        const q = question;
                        setChat([
                          ...chat,
                          { q, a: "See copilot response above." },
                        ]);
                        askAI(q);
                        setQuestion("");
                      }}
                    >
                      <Send size={17} />
                    </button>
                  </div>
                  <div className="chat-foot">
                    <Paperclip size={12} /> Responses are for learning support.
                    Verify important facts with your course material.
                  </div>
                </section>
              </div>
            </>
          )}
          {page === "My Planner" && (
            <>
              <div className="page-title split">
                <div>
                  <div className="eyebrow">
                    <CalendarDays size={14} /> TAKE CONTROL OF YOUR TIME
                  </div>
                  <h1>
                    My <span>Planner.</span>
                  </h1>
                  <p>One clear list. Fewer missed deadlines.</p>
                </div>
                <div className="task-count">
                  <b>{tasks.filter((t) => !t.done).length}</b>
                  <small>OPEN TASKS</small>
                </div>
              </div>
              <div className="planner-grid">
                <section className="panel add-panel">
                  <div className="panel-head">
                    <div>
                      <h3>Add a task</h3>
                      <p>Get it out of your head and into your plan.</p>
                    </div>
                    <div className="stat-icon purple">
                      <Plus size={18} />
                    </div>
                  </div>
                  <label className="field-label">What needs to get done?</label>
                  <input
                    value={newTask}
                    onChange={(e) => setNewTask(e.target.value)}
                    placeholder="e.g. Prepare for cryptography quiz"
                    onKeyDown={(e) => e.key === "Enter" && addTask()}
                  />
                  <label className="field-label">Due date</label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                  />
                  <button className="primary full" onClick={addTask}>
                    <Plus size={16} /> Add to planner
                  </button>
                  <div className="planner-hint">
                    <Lightbulb size={16} /> Break large assignments into smaller
                    tasks you can finish.
                  </div>
                </section>
                <section className="panel all-tasks">
                  <div className="panel-head">
                    <div>
                      <h3>Your task list</h3>
                      <p>Track progress as you go.</p>
                    </div>
                    <div className="searchbox">
                      <Search size={15} />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search tasks"
                      />
                    </div>
                  </div>
                  {filtered
                    .sort((a, b) => a.date.localeCompare(b.date))
                    .map((t) => (
                      <div className="task-row" key={t.id}>
                        <button
                          className={"check " + (t.done ? "checked" : "")}
                          onClick={() =>
                            setTasks(
                              tasks.map((x) =>
                                x.id === t.id ? { ...x, done: !x.done } : x,
                              ),
                            )
                          }
                        >
                          {t.done && <CheckCircle2 size={15} />}
                        </button>
                        <div className="task-info">
                          <b className={t.done ? "strike" : ""}>{t.title}</b>
                          <small>
                            {t.course} · {t.type}
                          </small>
                        </div>
                        <span className="task-date">{t.date}</span>
                        <button
                          className="delete"
                          onClick={() =>
                            setTasks(tasks.filter((x) => x.id !== t.id))
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  {!filtered.length && (
                    <div className="empty">
                      No matching tasks. Add a new one to get started.
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
          {page === "Assignment Studio" && (
            <>
              <div className="page-title">
                <div>
                  <div className="eyebrow">
                    <FileText size={14} /> FROM BRIEF TO FINISHED WORK
                  </div>
                  <h1>
                    Assignment <span>Studio.</span>
                  </h1>
                  <p>
                    Understand the requirements, build a strong draft and check
                    your work.
                  </p>
                </div>
              </div>
              <div className="study-layout">
                <section className="panel upload-panel">
                  <div className="panel-head">
                    <div>
                      <h3>What are we working on?</h3>
                      <p>
                        Use your uploaded assignment brief or describe the task.
                      </p>
                    </div>
                  </div>
                  <div className="suggestions vertical-suggestions">
                    <button
                      onClick={() => {
                        setPage("Study Brain");
                        setQuestion(
                          "Analyze my uploaded assignment briefs. List each task, exact requirements, submission format, marking criteria and deadline. Flag anything missing.",
                        );
                      }}
                    >
                      Extract assignment requirements
                    </button>
                    <button
                      onClick={() => {
                        setPage("Study Brain");
                        setQuestion(
                          "Help me write a complete assignment based on the uploaded brief. Start with an outline, then produce a well-structured draft, explain assumptions and identify claims that need citations.",
                        );
                      }}
                    >
                      Write an assignment draft
                    </button>
                    <button
                      onClick={() => {
                        setPage("Study Brain");
                        setQuestion(
                          "Review my assignment against the uploaded brief and marking rubric. Identify missing requirements, weak arguments and specific improvements.",
                        );
                      }}
                    >
                      Review my assignment
                    </button>
                    <button
                      onClick={() => {
                        setPage("Study Brain");
                        setQuestion(
                          "Create a study guide and practice quiz from the topics in my uploaded quiz announcements and lecture files. Include answers and explanations.",
                        );
                      }}
                    >
                      Prepare for a quiz
                    </button>
                    <button
                      onClick={() => {
                        setPage("Study Brain");
                        setQuestion(
                          "Build a realistic study plan for the next seven days using my timetable, upcoming exams, assignment deadlines and uploaded course material. Prioritize urgent work and respect class hours.",
                        );
                      }}
                    >
                      Build my 7-day study plan
                    </button>
                  </div>
                  <div className="planner-hint">
                    <Lightbulb size={16} /> The AI uses your uploaded brief and
                    notes as context. Check citation details and follow your
                    instructor's academic-integrity rules.
                  </div>
                </section>
                <section className="panel copilot-panel">
                  <div className="copilot-head">
                    <div className="ai-avatar">
                      <BrainCircuit size={20} />
                    </div>
                    <div>
                      <h3>Assignment workflow</h3>
                      <p>
                        <span className="online-dot" /> Ready when your
                        documents are uploaded
                      </p>
                    </div>
                  </div>
                  <div className="chat-area">
                    <div className="assistant-msg">
                      <div className="msg-avatar">
                        <Sparkles size={15} />
                      </div>
                      <div>
                        <b>How this works</b>
                        <p>
                          1. Upload the assignment brief and rubric in Study
                          Brain. 2. Ask me to extract requirements. 3. Generate
                          an outline or draft. 4. Ask me to critique the draft
                          against the rubric. 5. Verify references and submit
                          your own checked work.
                        </p>
                      </div>
                    </div>
                    <div className="answer-box">
                      <div className="answer-label">
                        <BookOpen size={14} /> YOUR KNOWLEDGE BASE
                      </div>
                      <p>
                        {documents.length} files uploaded ·{" "}
                        {material.length.toLocaleString()} characters available
                        to the copilot.
                      </p>
                    </div>
                    <button
                      className="primary full"
                      onClick={() => setPage("Study Brain")}
                    >
                      Open AI Copilot <ArrowUpRight size={15} />
                    </button>
                  </div>
                </section>
              </div>
            </>
          )}
          {page === "AI Quiz Lab" && (
            <>
              <div className="page-title">
                <div>
                  <div className="eyebrow">
                    <ClipboardList size={14} /> ACTIVE RECALL, POWERED BY AI
                  </div>
                  <h1>
                    AI Quiz <span>Lab.</span>
                  </h1>
                  <p>Turn passive reading into active learning.</p>
                </div>
              </div>
              <div className="quiz-layout">
                <section className="panel quiz-builder">
                  <div className="quiz-graphic">
                    <div className="quiz-orbit">
                      <ClipboardList size={38} />
                    </div>
                    <div className="q-bubble qb1">A</div>
                    <div className="q-bubble qb2">?</div>
                    <div className="q-bubble qb3">✓</div>
                  </div>
                  <h2>
                    Test what <span>you know.</span>
                  </h2>
                  <p>
                    Generate a practice quiz directly from your uploaded lecture
                    material. Questions are designed to test understanding, not
                    just memorization.
                  </p>
                  <div className="quiz-meta">
                    <span>
                      <FileText size={15} /> 5 questions
                    </span>
                    <span>
                      <Clock3 size={15} /> ~5 minutes
                    </span>
                    <span>
                      <Target size={15} /> Mixed difficulty
                    </span>
                  </div>
                  <button
                    className="primary full"
                    disabled={!material || busy}
                    onClick={generateQuiz}
                  >
                    <Sparkles size={16} />{" "}
                    {busy ? "Generating quiz..." : "Generate my quiz"}
                  </button>
                  {!material && (
                    <small className="warning">
                      Upload material in Study Brain first.
                    </small>
                  )}
                </section>
                <section className="panel quiz-workspace">
                  {quiz.length ? (
                    <>
                      <div className="quiz-top">
                        <span>
                          QUESTION {activeQ + 1} OF {quiz.length}
                        </span>
                        <span>
                          {Math.round(((activeQ + 1) / quiz.length) * 100)}%
                          COMPLETE
                        </span>
                      </div>
                      <div className="progress-track">
                        <i
                          style={{
                            width: ((activeQ + 1) / quiz.length) * 100 + "%",
                          }}
                        />
                      </div>
                      <h3>{quiz[activeQ]?.question}</h3>
                      <div className="options">
                        {quiz[activeQ]?.options?.map((o, i) => (
                          <button
                            className={selected[activeQ] === i ? "chosen" : ""}
                            onClick={() =>
                              setSelected({ ...selected, [activeQ]: i })
                            }
                          >
                            <span>{String.fromCharCode(65 + i)}</span>
                            {o}
                          </button>
                        ))}
                      </div>
                      <div className="quiz-nav">
                        <button
                          className="secondary"
                          disabled={activeQ === 0}
                          onClick={() => setActiveQ(activeQ - 1)}
                        >
                          Previous
                        </button>
                        {activeQ < quiz.length - 1 ? (
                          <button
                            className="primary"
                            onClick={() => setActiveQ(activeQ + 1)}
                          >
                            Next question <ChevronRight size={15} />
                          </button>
                        ) : (
                          <button
                            className="primary"
                            onClick={() => {
                              let s = quiz.reduce(
                                (n, q, i) =>
                                  n + (selected[i] === q.answer ? 1 : 0),
                                0,
                              );
                              setScore(s);
                            }}
                          >
                            Finish quiz <CheckCircle2 size={15} />
                          </button>
                        )}
                      </div>
                      {score !== null && (
                        <div className="score">
                          <b>
                            {score}/{quiz.length}
                          </b>
                          <span>
                            Your score · Review explanations and revisit weak
                            topics.
                          </span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="quiz-empty">
                      <div className="empty-icon">
                        <ChartNoAxesCombined size={29} />
                      </div>
                      <h3>Your next breakthrough starts here.</h3>
                      <p>
                        Your generated quiz will appear in this space. Choose
                        answers, submit and see how you did.
                      </p>
                      <div className="sample-q">
                        <span>EXAMPLE QUESTION</span>
                        <b>Which study method improves long-term recall?</b>
                        <small>
                          A. Rereading notes repeatedly
                          <br />
                          B. Active recall and spaced practice
                          <br />
                          C. Highlighting every paragraph
                        </small>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
          {page === "Focus Room" && (
            <>
              <div className="page-title">
                <div>
                  <div className="eyebrow">
                    <Timer size={14} /> PROTECT YOUR ATTENTION
                  </div>
                  <h1>
                    Focus <span>Room.</span>
                  </h1>
                  <p>One task. One timer. No unnecessary noise.</p>
                </div>
              </div>
              <div className="focus-layout">
                <section className="panel timer-panel">
                  <div className="timer-tabs">
                    <button
                      className={focus === 25 ? "sel" : ""}
                      onClick={() => {
                        setFocus(25);
                        setSeconds(1500);
                        setRunning(false);
                      }}
                    >
                      FOCUS · 25 MIN
                    </button>
                    <button
                      className={focus === 5 ? "sel" : ""}
                      onClick={() => {
                        setFocus(5);
                        setSeconds(300);
                        setRunning(false);
                      }}
                    >
                      SHORT BREAK · 5 MIN
                    </button>
                    <button
                      className={focus === 15 ? "sel" : ""}
                      onClick={() => {
                        setFocus(15);
                        setSeconds(900);
                        setRunning(false);
                      }}
                    >
                      LONG BREAK · 15 MIN
                    </button>
                  </div>
                  <div className="timer-wrap">
                    <svg viewBox="0 0 260 260">
                      <circle
                        cx="130"
                        cy="130"
                        r="112"
                        className="timer-track"
                      />
                      <circle
                        cx="130"
                        cy="130"
                        r="112"
                        className="timer-progress"
                        style={{
                          strokeDashoffset: 704 * (1 - seconds / (focus * 60)),
                        }}
                      />
                    </svg>
                    <div className="timer-center">
                      <span>
                        {running ? "STAY IN THE ZONE" : "READY WHEN YOU ARE"}
                      </span>
                      <strong>{fmt(seconds)}</strong>
                      <small>
                        {focus === 25
                          ? "DEEP WORK SESSION"
                          : focus === 5
                            ? "RESET YOUR MIND"
                            : "RECHARGE & RESET"}
                      </small>
                    </div>
                  </div>
                  <div className="timer-controls">
                    <button
                      className="primary"
                      onClick={() => {
                        if (seconds === 0) setSeconds(focus * 60);
                        setRunning(!running);
                      }}
                    >
                      {running
                        ? "Pause session"
                        : seconds === 0
                          ? "Start again"
                          : "Start focusing"}
                    </button>
                    <button
                      className="reset"
                      onClick={() => {
                        setRunning(false);
                        setSeconds(focus * 60);
                      }}
                    >
                      Reset
                    </button>
                  </div>
                  <p className="focus-quote">
                    “You don't need more time. You need fewer distractions.”
                  </p>
                </section>
                <section className="focus-aside">
                  <div className="panel focus-note">
                    <div className="stat-icon purple">
                      <Target size={18} />
                    </div>
                    <h3>Set one intention.</h3>
                    <p>
                      Before you start, decide what “done” looks like for this
                      session.
                    </p>
                    <textarea placeholder="I will finish reviewing Lecture 08..." />
                  </div>
                  <div className="panel focus-rules">
                    <h3>Focus protocol</h3>
                    <div>
                      <CheckCircle2 size={16} /> Silence notifications
                    </div>
                    <div>
                      <CheckCircle2 size={16} /> Keep one task open
                    </div>
                    <div>
                      <CheckCircle2 size={16} /> Take a real break after
                    </div>
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
        <footer>
          {" "}
          <span>CAMPUSIQ</span> · Built for students who want to work smarter.{" "}
          <span className="footer-right">
            Your data stays in this browser unless you use the AI service.
          </span>
        </footer>
      </main>
    </div>
  );
}
function localAnswer(q, m) {
  if (!m)
    return "I need some course material before I can give a grounded answer. Upload a PDF or paste your notes in the Knowledge Source panel, then ask again. You can also add a Gemini API key during deployment to enable the AI copilot.";
  const terms = m.split(/\s+/).filter((w) => w.length > 5);
  const hits = terms.filter((w) => q.toLowerCase().includes(w.toLowerCase()));
  return `I have your material (${m.length.toLocaleString()} characters), but the live AI endpoint is not configured yet.\n\nTo activate full AI explanations, add GEMINI_API_KEY in your deployment environment.\n\nIn the meantime, your material is saved locally. Try asking a more specific question after enabling the AI service.`;
}

createRoot(document.getElementById("root")).render(<App />);
