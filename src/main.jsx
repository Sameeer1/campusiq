import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  LayoutDashboard,
  LogOut,
  Menu,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  User,
  X
} from "lucide-react";
import { supabase, supabaseConfigError } from "./supabase.js";
import "./style.css";

const MATERIALS_STORAGE_PREFIX = "campusiq_materials_v1_";
const MAX_MATERIAL_CHARS = 30000;

function readUserMaterials(userId) {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(`${MATERIALS_STORAGE_PREFIX}${userId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUserMaterials(userId, items) {
  if (!userId) return;
  try {
    localStorage.setItem(`${MATERIALS_STORAGE_PREFIX}${userId}`, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

async function extractTextFromFile(file) {
  const lower = file.name.toLowerCase();

  if (lower.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return result.value || "";
  }

  if (/\.(xlsx|xls|csv)$/i.test(lower)) {
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
    return workbook.SheetNames
      .map(name => `SHEET: ${name}\n${XLSX.utils.sheet_to_csv(workbook.Sheets[name])}`)
      .join("\n\n");
  }

  if (lower.endsWith(".pdf")) {
    throw new Error("PDF text extraction is not enabled in the browser; export as DOCX/TXT or paste key excerpts below.");
  }

  return await file.text();
}

function formatTimer(totalSeconds) {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const secs = String(totalSeconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [page, setPage] = useState("Dashboard");
  const [modal, setModal] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authView, setAuthView] = useState(
    window.location.pathname === "/reset-password" ? "reset" : "signin"
  );
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDate, setTaskDate] = useState("");
  const [editing, setEditing] = useState(null);

  const [theme, setTheme] = useState("light");
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [notice, setNotice] = useState("");
  const noticeTimerRef = useRef(null);
  const loadedUserIdRef = useRef(null);

  // STUDY MATERIALS STATES
  const [materials, setMaterials] = useState([]);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [syncingDeadlines, setSyncingDeadlines] = useState(false);

  // AI STUDY STATES
  const [aiMessages, setAiMessages] = useState([]);
  const [aiInput, setAiInput] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [useMaterialsContext, setUseMaterialsContext] = useState(true);
  const chatEndRef = useRef(null);

  // FOCUS TIMER STATES
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [focusSeconds, setFocusSeconds] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusIntention, setFocusIntention] = useState("");

  const notify = (message) => {
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(""), 4500);
  };

  // THEME
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // AUTO-SCROLL AI CHAT
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [aiMessages, aiBusy]);

  // FOCUS TIMER TICK
  useEffect(() => {
    if (!focusRunning) return;
    const timer = setInterval(() => {
      setFocusSeconds(prev => {
        if (prev <= 1) {
          setFocusRunning(false);
          notify("Focus session complete! Take a short break.");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [focusRunning]);

  // PERSIST STUDY MATERIALS PER USER
  useEffect(() => {
    if (user?.id) {
      writeUserMaterials(user.id, materials);
    }
  }, [user?.id, materials]);

  // LOAD STUDENT PROFILE AND TASKS
  async function loadUserData(currentUser) {
    if (!supabase || !currentUser) return;
    const id = currentUser.id;
    loadedUserIdRef.current = id;

    setMaterials(readUserMaterials(id));

    const { data: existing, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      notify(error.message);
      return;
    }

    let currentProfile = existing;

    if (!existing) {
      const newProfile = {
        id,
        full_name:
          currentUser.user_metadata?.full_name ||
          currentUser.email?.split("@")[0] ||
          "Student",
        theme: "light",
        notifications: true
      };

      const { data, error: insertError } = await supabase
        .from("profiles")
        .insert(newProfile)
        .select()
        .single();

      if (insertError) {
        notify(insertError.message);
        return;
      }

      currentProfile = data;
    }

    setProfile(currentProfile);
    setName(currentProfile.full_name || "");
    setTheme(currentProfile.theme || "light");
    setNotificationsEnabled(currentProfile.notifications ?? true);

    const { data: taskData, error: taskError } = await supabase
      .from("tasks")
      .select("*")
      .eq("user_id", id)
      .order("created_at", { ascending: false });

    if (taskError) {
      notify(taskError.message);
    } else {
      setTasks(taskData || []);
    }
  }

  // AUTHENTICATION AND SESSION
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    async function initialize() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (mounted && data.session?.user) {
          setUser(data.session.user);
          await loadUserData(data.session.user);
        }
      } catch (error) {
        if (mounted) notify(error.message);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    initialize();

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      if (event === "PASSWORD_RECOVERY") {
        setAuthView("reset");
        if (window.location.pathname !== "/reset-password") {
          window.history.replaceState({}, "", "/reset-password");
        }
      }

      const nextUser = session?.user ?? null;
      setUser(nextUser);

      if (!nextUser) {
        loadedUserIdRef.current = null;
        setProfile(null);
        setTasks([]);
        setMaterials([]);
        return;
      }

      if (loadedUserIdRef.current !== nextUser.id) {
        loadUserData(nextUser);
      }
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // SIGN IN AND SIGN UP
  async function authenticate(mode) {
    if (!supabase || authBusy) return;

    if (!email.trim() || !password) {
      notify("Enter your email and password.");
      return;
    }

    if (mode === "signup" && !name.trim()) {
      notify("Enter your full name.");
      return;
    }

    if (mode === "signup" && password.length < 6) {
      notify("Password must contain at least 6 characters.");
      return;
    }

    setAuthBusy(true);

    try {
      const result = mode === "signup"
        ? await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: { full_name: name.trim() },
              emailRedirectTo: window.location.origin
            }
          })
        : await supabase.auth.signInWithPassword({
            email: email.trim(),
            password
          });

      if (result.error) throw result.error;

      if (mode === "signup" && !result.data.session) {
        notify("Account created. Check your email to confirm your account, then sign in.");
        setAuthView("signin");
        setPassword("");
        return;
      }

      const currentUser = result.data.user;
      if (currentUser) {
        setUser(currentUser);
        await loadUserData(currentUser);
        setModal("");
        setPassword("");
        notify("Welcome to CAMPUSIQ!");
      }
    } catch (error) {
      notify(error.message);
    } finally {
      setAuthBusy(false);
    }
  }

  // PASSWORD RECOVERY
  async function sendPasswordReset() {
    if (!supabase || authBusy) return;
    if (!email.trim()) return notify("Enter your account email address.");
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`
      });
      if (error) throw error;
      notify("If an account exists for this email, a password-reset link has been sent.");
      setAuthView("signin");
    } catch (error) {
      notify(error.message || "Could not send the reset email.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function updatePassword() {
    if (!supabase || authBusy) return;
    if (!user) {
      notify("Your recovery link has expired or is missing. Request a new password reset link.");
      return;
    }
    if (newPassword.length < 6) return notify("New password must contain at least 6 characters.");
    if (newPassword !== confirmPassword) return notify("The passwords do not match.");

    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      await supabase.auth.signOut();
      loadedUserIdRef.current = null;
      setUser(null);
      setProfile(null);
      setTasks([]);
      setMaterials([]);
      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setAuthView("signin");
      window.history.replaceState({}, "", "/");
      notify("Password updated. Sign in with your new password.");
    } catch (error) {
      notify(error.message || "Password could not be updated. Request a new reset link.");
    } finally {
      setAuthBusy(false);
    }
  }

  // LOGOUT
  async function logout() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) return notify(error.message);

    loadedUserIdRef.current = null;
    setUser(null);
    setProfile(null);
    setTasks([]);
    setMaterials([]);
    setAiMessages([]);
    setPage("Dashboard");
    setModal("");
    notify("Logged out successfully.");
  }

  // SAVE PROFILE SETTINGS
  async function saveProfile() {
    if (!supabase || !user || !name.trim()) {
      notify("Please enter your name.");
      return;
    }

    const { data, error } = await supabase
      .from("profiles")
      .upsert({
        id: user.id,
        full_name: name.trim(),
        theme,
        notifications: notificationsEnabled,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return notify(error.message);

    setProfile(data);
    setModal("");
    notify("Settings saved successfully.");
  }

  // CREATE OR UPDATE TASK
  async function saveTask() {
    if (!supabase || !user) return;
    if (!taskTitle.trim()) {
      notify("Enter a task title.");
      return;
    }

    const task = {
      user_id: user.id,
      title: taskTitle.trim(),
      due_date: taskDate || null
    };

    const result = editing
      ? await supabase
          .from("tasks")
          .update(task)
          .eq("id", editing.id)
          .eq("user_id", user.id)
          .select()
          .single()
      : await supabase
          .from("tasks")
          .insert(task)
          .select()
          .single();

    if (result.error) return notify(result.error.message);

    if (editing) {
      setTasks(old => old.map(t => (t.id === editing.id ? result.data : t)));
    } else {
      setTasks(old => [result.data, ...old]);
    }

    setTaskTitle("");
    setTaskDate("");
    setEditing(null);
    setModal("");
    notify("Task saved.");
  }

  // COMPLETE OR UNCOMPLETE TASK
  async function toggleTask(task) {
    if (!supabase || !user) return;
    const { data, error } = await supabase
      .from("tasks")
      .update({ completed: !task.completed })
      .eq("id", task.id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error) return notify(error.message);

    setTasks(old => old.map(t => (t.id === task.id ? data : t)));
  }

  // DELETE TASK
  async function deleteTask(id) {
    if (!supabase || !user) return;
    if (!window.confirm("Delete this task?")) return;

    const { error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) return notify(error.message);

    setTasks(old => old.filter(t => t.id !== id));
    notify("Task deleted.");
  }

  function editTask(task) {
    setEditing(task);
    setTaskTitle(task.title);
    setTaskDate(task.due_date || "");
    setModal("task");
  }

  // STUDY MATERIALS HANDLERS
  async function handleFileUpload(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const added = [];
    for (const file of files) {
      try {
        const extracted = (await extractTextFromFile(file)).trim();
        if (!extracted) {
          notify(`No readable text found in ${file.name}.`);
          continue;
        }
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          type: file.name.split(".").pop()?.toUpperCase() || "TEXT",
          content: extracted.slice(0, MAX_MATERIAL_CHARS),
          addedAt: new Date().toISOString()
        });
      } catch (error) {
        notify(`${file.name}: ${error.message}`);
      }
    }

    if (added.length) {
      setMaterials(prev => [...added, ...prev]);
      notify(`Added ${added.length} study ${added.length === 1 ? "file" : "files"}.`);
    }
  }

  function addNoteMaterial(e) {
    e.preventDefault();
    if (!noteBody.trim()) {
      notify("Paste or write some study notes first.");
      return;
    }

    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: noteTitle.trim() || `Study Notes (${new Date().toLocaleDateString()})`,
      type: "NOTE",
      content: noteBody.trim().slice(0, MAX_MATERIAL_CHARS),
      addedAt: new Date().toISOString()
    };

    setMaterials(prev => [item, ...prev]);
    setNoteTitle("");
    setNoteBody("");
    notify("Study note saved to your library.");
  }

  function removeMaterial(id) {
    setMaterials(prev => prev.filter(m => m.id !== id));
    notify("Material removed.");
  }

  const combinedMaterialsContext = useMemo(() => {
    if (!materials.length) return "";
    return materials
      .map(m => `===== ${m.name} (${m.type}) =====\n${m.content}`)
      .join("\n\n")
      .slice(0, MAX_MATERIAL_CHARS);
  }, [materials]);

  async function extractDeadlinesFromMaterials() {
    if (!combinedMaterialsContext || syncingDeadlines || !supabase || !user) return;
    setSyncingDeadlines(true);

    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "extract",
          context: combinedMaterialsContext,
          message: "Extract all explicit dated exams, quizzes, assignments, and milestones from my uploaded study materials."
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not extract deadlines.");

      const match = (data.reply || "").match(/\{[\s\S]*\}/);
      if (!match) throw new Error("AI did not return structured dates.");

      const parsed = JSON.parse(match[0]);
      const validItems = (parsed.items || []).filter(
        item => item?.title && /^\d{4}-\d{2}-\d{2}$/.test(item.due_date || "")
      );

      if (!validItems.length) {
        notify("No explicit YYYY-MM-DD deadlines were found in your materials.");
        return;
      }

      const newRows = validItems
        .filter(item => !tasks.some(t => t.title === item.title && t.due_date === item.due_date))
        .map(item => ({
          user_id: user.id,
          title: String(item.title).slice(0, 200),
          due_date: item.due_date
        }));

      if (!newRows.length) {
        notify("All extracted deadlines are already in your planner.");
        return;
      }

      const { data: inserted, error } = await supabase
        .from("tasks")
        .insert(newRows)
        .select();

      if (error) throw error;

      setTasks(prev => [...(inserted || []), ...prev]);
      notify(`Added ${inserted?.length || 0} deadlines to My Planner.`);
    } catch (error) {
      notify(error.message || "Could not extract deadlines.");
    } finally {
      setSyncingDeadlines(false);
    }
  }

  // CAMPUSIQ AI ASSISTANT
  async function sendAIMessage(e) {
    e.preventDefault();
    const question = aiInput.trim();
    if (!question || aiBusy) return;

    const previousHistory = aiMessages;
    setAiMessages(old => [...old, { role: "user", text: question }]);
    setAiInput("");
    setAiBusy(true);

    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: question,
          history: previousHistory,
          context: useMaterialsContext ? combinedMaterialsContext : ""
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "AI service request failed.");
      }

      if (!data.reply) {
        throw new Error("AI returned an empty response.");
      }

      setAiMessages(old => [...old, { role: "assistant", text: data.reply }]);
    } catch (error) {
      notify(error.message);
      setAiMessages(old => [
        ...old,
        { role: "assistant", text: `Unable to complete request: ${error.message}` }
      ]);
    } finally {
      setAiBusy(false);
    }
  }

  function startNewChat() {
    if (aiBusy) return;
    setAiMessages([]);
    setAiInput("");
    notify("New conversation started.");
  }

  function selectFocusPreset(minutes) {
    setFocusRunning(false);
    setFocusMinutes(minutes);
    setFocusSeconds(minutes * 60);
  }

  const completed = tasks.filter(t => t.completed).length;
  const progress = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;

  if (supabaseConfigError) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="brand">✦ CAMPUSIQ</div>
          <h1>Configuration required.</h1>
          <p>{supabaseConfigError}</p>
        </div>
      </div>
    );
  }

  // LOADING SCREEN
  if (loading) {
    return <div className="loading">Loading CAMPUSIQ...</div>;
  }

  // PASSWORD RECOVERY SCREEN
  if (authView === "reset") {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="brand">✦ CAMPUSIQ</div>
          <h1>Set a new password.</h1>
          <p>
            {user
              ? "Choose a new password for your CAMPUSIQ account."
              : "Open the recovery link from your email to continue, or request a new link."}
          </p>
          <label>New password</label>
          <input
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={e => setNewPassword(e.target.value)}
            placeholder="At least 6 characters"
          />
          <label>Confirm new password</label>
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            onKeyDown={e => {
              if (e.key === "Enter") updatePassword();
            }}
          />
          <button onClick={updatePassword} disabled={authBusy || !user}>
            {authBusy ? "Updating..." : "Update password"}
          </button>
          <button
            className="secondary"
            onClick={() => {
              setAuthView("signin");
              window.history.replaceState({}, "", "/");
            }}
          >
            Back to sign in
          </button>
        </div>
        {notice && <div className="toast">{notice}</div>}
      </div>
    );
  }

  // SIGN IN / SIGN UP SCREEN
  if (!user) {
    const isSignup = authView === "signup";
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="brand">✦ CAMPUSIQ</div>
          {authView === "forgot" ? (
            <>
              <h1>Reset your password.</h1>
              <p>Enter your account email and we will send a recovery link.</p>
              <label>Email address</label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="student@example.com"
                onKeyDown={e => {
                  if (e.key === "Enter") sendPasswordReset();
                }}
              />
              <button onClick={sendPasswordReset} disabled={authBusy}>
                {authBusy ? "Sending..." : "Send reset link"}
              </button>
              <button className="secondary" onClick={() => setAuthView("signin")}>
                Back to sign in
              </button>
            </>
          ) : (
            <>
              <h1>{isSignup ? "Create your account." : "Your university, organized."}</h1>
              <p>One intelligent workspace for your academic life.</p>
              <div className="auth-tabs">
                <button
                  type="button"
                  className={!isSignup ? "active" : ""}
                  onClick={() => setAuthView("signin")}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className={isSignup ? "active" : ""}
                  onClick={() => setAuthView("signup")}
                >
                  Create account
                </button>
              </div>
              {isSignup && (
                <>
                  <label>Full name</label>
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Your full name"
                    autoComplete="name"
                  />
                </>
              )}
              <label>Email address</label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="student@example.com"
              />
              <label>Password</label>
              <input
                type="password"
                autoComplete={isSignup ? "new-password" : "current-password"}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter password"
                onKeyDown={e => {
                  if (e.key === "Enter") authenticate(isSignup ? "signup" : "signin");
                }}
              />
              <button
                onClick={() => authenticate(isSignup ? "signup" : "signin")}
                disabled={authBusy}
              >
                {authBusy
                  ? isSignup
                    ? "Creating account..."
                    : "Signing in..."
                  : isSignup
                  ? "Create account"
                  : "Sign in"}
              </button>
              {!isSignup && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setAuthView("forgot")}
                >
                  Forgot password?
                </button>
              )}
            </>
          )}
        </div>
        {notice && <div className="toast">{notice}</div>}
      </div>
    );
  }

  const navItems = [
    ["Dashboard", LayoutDashboard],
    ["My Planner", CalendarDays],
    ["Study Materials", BookOpen],
    ["AI Study", Sparkles],
    ["Focus Room", Clock]
  ];

  // MAIN APPLICATION
  return (
    <div className="app">
      <aside className={`sidebar ${mobileNavOpen ? "open" : ""}`}>
        <div className="sidebar-header">
          <div className="brand">✦ CAMPUSIQ</div>
          <button
            className="mobile-close"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <p className="nav-label">WORKSPACE</p>

        {navItems.map(([item, Icon]) => (
          <button
            key={item}
            className={page === item ? "nav active" : "nav"}
            onClick={() => {
              setPage(item);
              setMobileNavOpen(false);
            }}
          >
            <Icon size={18} />
            <span>{item}</span>
          </button>
        ))}

        <div className="sidebar-bottom">
          <button
            className="nav"
            onClick={() => {
              setModal("settings");
              setMobileNavOpen(false);
            }}
          >
            <Settings size={18} />
            <span>Settings</span>
          </button>

          <button
            className="nav"
            onClick={() => {
              setModal("account");
              setMobileNavOpen(false);
            }}
          >
            <User size={18} />
            <span>Account</span>
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <div>
              <span className="muted">YOUR UNIVERSITY WORKSPACE</span>
              <h3>{page}</h3>
            </div>
          </div>

          <button
            className="profile-button"
            onClick={() => setModal("account")}
          >
            <span className="avatar">
              {(profile?.full_name || "S")[0].toUpperCase()}
            </span>
            {profile?.full_name || "Student"} ▾
          </button>
        </header>

        {/* DASHBOARD */}
        {page === "Dashboard" && (
          <>
            <section className="hero">
              <span className="eyebrow">YOUR PERSONAL STUDY COMMAND CENTRE</span>
              <h1>
                Less chaos.
                <br />
                <span>More clarity.</span>
              </h1>
              <p>
                Turn your lectures, deadlines and goals into a plan you can actually follow.
              </p>
              <div className="hero-actions">
                <button onClick={() => setPage("My Planner")}>
                  Build my study plan →
                </button>
                <button className="hero-secondary" onClick={() => setPage("AI Study")}>
                  Ask AI Copilot
                </button>
              </div>
            </section>

            <section className="stats">
              <div className="stat clickable" onClick={() => setPage("My Planner")}>
                <span>TASKS COMPLETED</span>
                <h2>
                  {completed}/{tasks.length}
                </h2>
                <p>{progress}% of your task list</p>
              </div>

              <div className="stat clickable" onClick={() => setPage("Study Materials")}>
                <span>STUDY MATERIALS</span>
                <h2>
                  {materials.length} {materials.length === 1 ? "file" : "files"}
                </h2>
                <p>
                  {materials.length
                    ? "Ready for AI Study & deadline sync"
                    : "Upload DOCX, CSV, XLSX or notes"}
                </p>
              </div>

              <div className="stat clickable" onClick={() => setPage("Focus Room")}>
                <span>FOCUS SESSION</span>
                <h2>{focusRunning ? formatTimer(focusSeconds) : `${focusMinutes} min`}</h2>
                <p>{focusRunning ? "Timer running" : "Open Focus Room timer"}</p>
              </div>
            </section>

            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>Today's tasks</h2>
                  <p>Your academic priorities</p>
                </div>

                <button
                  onClick={() => {
                    setEditing(null);
                    setTaskTitle("");
                    setTaskDate("");
                    setModal("task");
                  }}
                >
                  <Plus size={16} /> Add task
                </button>
              </div>

              <TaskList
                tasks={tasks.slice(0, 5)}
                toggleTask={toggleTask}
                editTask={editTask}
                deleteTask={deleteTask}
              />
            </section>
          </>
        )}

        {/* PLANNER */}
        {page === "My Planner" && (
          <section className="panel">
            <div className="section-heading">
              <div>
                <h2>My Planner</h2>
                <p>Manage your academic tasks and deadlines.</p>
              </div>

              <button
                onClick={() => {
                  setEditing(null);
                  setTaskTitle("");
                  setTaskDate("");
                  setModal("task");
                }}
              >
                <Plus size={16} /> New task
              </button>
            </div>

            <TaskList
              tasks={tasks}
              toggleTask={toggleTask}
              editTask={editTask}
              deleteTask={deleteTask}
            />
          </section>
        )}

        {/* STUDY MATERIALS */}
        {page === "Study Materials" && (
          <div className="materials-grid">
            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>Study Materials</h2>
                  <p>Upload course files or paste lecture notes for AI Study.</p>
                </div>
                <button
                  className="secondary"
                  disabled={!materials.length || syncingDeadlines}
                  onClick={extractDeadlinesFromMaterials}
                >
                  <Sparkles size={15} />{" "}
                  {syncingDeadlines ? "Extracting..." : "Extract deadlines to Planner"}
                </button>
              </div>

              <label className="upload-dropzone">
                <input
                  type="file"
                  multiple
                  accept=".txt,.md,.csv,.json,.docx,.xlsx,.xls"
                  onChange={e => {
                    handleFileUpload(e.target.files);
                    e.target.value = "";
                  }}
                />
                <Upload size={22} />
                <strong>Choose files to upload</strong>
                <span>Supports DOCX, XLSX, XLS, CSV, TXT, and MD (saved locally per account)</span>
              </label>

              <form className="note-form" onSubmit={addNoteMaterial}>
                <label>Note title</label>
                <input
                  value={noteTitle}
                  onChange={e => setNoteTitle(e.target.value)}
                  placeholder="e.g. Week 4 Algorithms Lecture"
                />
                <label>Paste lecture notes or syllabus</label>
                <textarea
                  rows={5}
                  value={noteBody}
                  onChange={e => setNoteBody(e.target.value)}
                  placeholder="Paste syllabus dates, lecture notes, or assignment brief..."
                />
                <button type="submit">
                  <Plus size={15} /> Save note
                </button>
              </form>
            </section>

            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>Your Library ({materials.length})</h2>
                  <p>Used as context when chatting with CAMPUSIQ AI.</p>
                </div>
              </div>

              {!materials.length ? (
                <p className="empty">No study materials added yet.</p>
              ) : (
                <div className="material-list">
                  {materials.map(item => (
                    <div className="material-item" key={item.id}>
                      <FileText size={18} />
                      <div className="material-meta">
                        <strong>{item.name}</strong>
                        <small>
                          {item.type} · {item.content.length.toLocaleString()} chars
                        </small>
                      </div>
                      <button
                        className="icon-btn"
                        onClick={() => removeMaterial(item.id)}
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* REAL AI STUDY ASSISTANT */}
        {page === "AI Study" && (
          <section className="panel ai-panel">
            <div className="section-heading">
              <div>
                <h2>✦ CAMPUSIQ AI Study Assistant</h2>
                <p>Your personal academic AI assistant.</p>
              </div>

              <div className="ai-header-actions">
                {materials.length > 0 && (
                  <label className="context-toggle">
                    <input
                      type="checkbox"
                      checked={useMaterialsContext}
                      onChange={e => setUseMaterialsContext(e.target.checked)}
                    />
                    <span>Use {materials.length} study {materials.length === 1 ? "file" : "files"}</span>
                  </label>
                )}
                <button
                  className="secondary"
                  onClick={startNewChat}
                  disabled={aiBusy}
                >
                  + New chat
                </button>
              </div>
            </div>

            <div className="ai-welcome">
              <h2>What are we studying today?</h2>
              <p>
                Ask questions, understand difficult concepts, solve problems, or prepare for examinations.
              </p>

              <div className="ai-suggestions">
                {[
                  "Explain a difficult concept step by step",
                  "Help me prepare for my exam",
                  "Generate 10 practice MCQs",
                  "Summarize my lecture notes"
                ].map((suggestion, index) => (
                  <button
                    key={index}
                    type="button"
                    className="secondary"
                    onClick={() => setAiInput(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>

            <div className="ai-chat">
              {aiMessages.length === 0 && (
                <div className="ai-empty">
                  <h3>Welcome to CAMPUSIQ AI</h3>
                  <p>
                    Start by asking an academic question. Your conversation will appear here.
                  </p>
                </div>
              )}

              {aiMessages.map((msg, index) => (
                <div key={index} className={`ai-message ${msg.role}`}>
                  <strong>{msg.role === "user" ? "You" : "✦ CAMPUSIQ AI"}</strong>
                  <p>{msg.text}</p>
                </div>
              ))}

              {aiBusy && (
                <div className="ai-message assistant">
                  <strong>✦ CAMPUSIQ AI</strong>
                  <p>Thinking and preparing your answer...</p>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form className="ai-input-area" onSubmit={sendAIMessage}>
              <input
                value={aiInput}
                onChange={e => setAiInput(e.target.value)}
                placeholder="Ask CAMPUSIQ anything..."
                disabled={aiBusy}
              />
              <button type="submit" disabled={aiBusy || !aiInput.trim()}>
                <Send size={15} /> {aiBusy ? "Thinking..." : "Send"}
              </button>
            </form>

            <p className="muted ai-disclaimer">
              AI-generated answers may contain errors. Verify important academic information.
            </p>
          </section>
        )}

        {/* FOCUS ROOM */}
        {page === "Focus Room" && (
          <div className="focus-grid">
            <section className="panel focus-timer-panel">
              <div className="focus-presets">
                <button
                  className={focusMinutes === 25 ? "" : "secondary"}
                  onClick={() => selectFocusPreset(25)}
                >
                  Focus · 25m
                </button>
                <button
                  className={focusMinutes === 5 ? "" : "secondary"}
                  onClick={() => selectFocusPreset(5)}
                >
                  Short Break · 5m
                </button>
                <button
                  className={focusMinutes === 15 ? "" : "secondary"}
                  onClick={() => selectFocusPreset(15)}
                >
                  Long Break · 15m
                </button>
              </div>

              <div className="focus-clock">
                <Flame size={24} />
                <strong>{formatTimer(focusSeconds)}</strong>
                <span>{focusRunning ? "DEEP WORK IN PROGRESS" : "READY TO FOCUS"}</span>
              </div>

              <div className="focus-controls">
                <button
                  onClick={() => {
                    if (focusSeconds === 0) setFocusSeconds(focusMinutes * 60);
                    setFocusRunning(r => !r);
                  }}
                >
                  {focusRunning ? <Pause size={16} /> : <Play size={16} />}
                  {focusRunning ? "Pause" : focusSeconds === 0 ? "Restart" : "Start session"}
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    setFocusRunning(false);
                    setFocusSeconds(focusMinutes * 60);
                  }}
                >
                  <RotateCcw size={16} /> Reset
                </button>
              </div>
            </section>

            <section className="panel">
              <h2>Session Intention</h2>
              <p>Pick one clear goal before starting the timer.</p>
              <textarea
                rows={5}
                value={focusIntention}
                onChange={e => setFocusIntention(e.target.value)}
                placeholder="e.g. Finish reviewing Lecture 4 slides and solve 5 practice problems..."
              />
              <div className="focus-checklist">
                <div><CheckCircle2 size={16} /> Silence non-essential notifications</div>
                <div><CheckCircle2 size={16} /> Keep one subject open at a time</div>
                <div><CheckCircle2 size={16} /> Take a real break when the timer ends</div>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* MODALS */}
      {modal && (
        <div
          className="overlay"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setModal("");
          }}
        >
          <div className="modal">
            <button className="close" onClick={() => setModal("")} aria-label="Close modal">
              ✕
            </button>

            {modal === "account" && (
              <>
                <h2>My Account</h2>
                <div className="account-avatar">
                  {(profile?.full_name || "S")[0].toUpperCase()}
                </div>
                <h3>{profile?.full_name || "Student"}</h3>
                <p>{user.email}</p>
                <p className="muted">Account ID: {user.id.slice(0, 8)}...</p>
                <button className="danger" onClick={logout}>
                  <LogOut size={16} /> Sign out
                </button>
              </>
            )}

            {modal === "settings" && (
              <>
                <h2>Settings</h2>
                <label>Display name</label>
                <input value={name} onChange={e => setName(e.target.value)} />

                <label>Appearance</label>
                <select value={theme} onChange={e => setTheme(e.target.value)}>
                  <option value="light">Light mode</option>
                  <option value="dark">Dark mode</option>
                </select>

                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={notificationsEnabled}
                    onChange={e => setNotificationsEnabled(e.target.checked)}
                  />
                  <span>Enable study & deadline reminders</span>
                </label>

                <button onClick={saveProfile}>Save settings</button>
              </>
            )}

            {modal === "task" && (
              <>
                <h2>{editing ? "Edit task" : "Create task"}</h2>
                <label>Task title</label>
                <input
                  value={taskTitle}
                  onChange={e => setTaskTitle(e.target.value)}
                  placeholder="e.g. Complete assignment"
                  onKeyDown={e => {
                    if (e.key === "Enter") saveTask();
                  }}
                />
                <label>Due date</label>
                <input
                  type="date"
                  value={taskDate}
                  onChange={e => setTaskDate(e.target.value)}
                />
                <button onClick={saveTask}>
                  {editing ? "Update task" : "Create task"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {notice && <div className="toast">{notice}</div>}
    </div>
  );
}

// TASK LIST COMPONENT
function TaskList({ tasks, toggleTask, editTask, deleteTask }) {
  if (!tasks.length) {
    return <p className="empty">No tasks yet. Add your first task.</p>;
  }

  return (
    <div className="task-list">
      {tasks.map(task => (
        <div className="task" key={task.id}>
          <input
            type="checkbox"
            checked={!!task.completed}
            onChange={() => toggleTask(task)}
          />

          <div className="task-info">
            <strong className={task.completed ? "done" : ""}>{task.title}</strong>
            <small>{task.due_date || "No deadline"}</small>
          </div>

          <button
            className="icon-btn"
            onClick={() => editTask(task)}
            aria-label={`Edit ${task.title}`}
          >
            <Pencil size={15} />
          </button>

          <button
            className="icon-btn"
            onClick={() => deleteTask(task.id)}
            aria-label={`Delete ${task.title}`}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
