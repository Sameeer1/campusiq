import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import "./style.css";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment variables, then redeploy."
  );
}

const supabase = createClient(supabaseUrl, supabaseKey);

function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [page, setPage] = useState("Dashboard");
  const [modal, setModal] = useState("");
  const [loading, setLoading] = useState(true);
  const [authView, setAuthView] = useState(window.location.pathname === "/reset-password" ? "reset" : "signin");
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
  const [notice, setNotice] = useState("");

  // AI STUDY STATES
  const [aiMessages, setAiMessages] = useState([]);
  const [aiInput, setAiInput] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const notify = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 4000);
  };

  // AUTHENTICATION AND SESSION
  useEffect(() => {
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

    const { data } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!mounted) return;

        if (event === "PASSWORD_RECOVERY") {
          setAuthView("reset");
          window.history.replaceState({}, "", "/reset-password");
        }

        setUser(session?.user ?? null);

        if (!session?.user) {
          setProfile(null);
          setTasks([]);
        }
      }
    );

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // THEME
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // LOAD STUDENT PROFILE AND TASKS
  async function loadUserData(currentUser) {
    const id = currentUser.id;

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

  // SIGN IN AND SIGN UP
  async function authenticate(mode) {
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

    setLoading(true);

    try {
      let result;

      if (mode === "signup") {
        result = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: name.trim()
            },
            emailRedirectTo: window.location.origin
          }
        });
      } else {
        result = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });
      }

      if (result.error) throw result.error;

      if (mode === "signup" && !result.data.session) {
        notify(
          "Account created. Check your email and confirm your account."
        );
        return;
      }

      const currentUser = result.data.user;

      if (currentUser) {
        setUser(currentUser);
        await loadUserData(currentUser);
        setModal("");
        notify("Welcome to CAMPUSIQ!");
      }
    } catch (error) {
      notify(error.message);
    } finally {
      setLoading(false);
    }
  }

  // PASSWORD RECOVERY
  async function sendPasswordReset() {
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
    if (newPassword.length < 6) return notify("New password must contain at least 6 characters.");
    if (newPassword !== confirmPassword) return notify("The passwords do not match.");
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      await supabase.auth.signOut();
      setUser(null);
      setProfile(null);
      setTasks([]);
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
    const { error } = await supabase.auth.signOut();

    if (error) return notify(error.message);

    setUser(null);
    setProfile(null);
    setTasks([]);
    setAiMessages([]);
    setPage("Dashboard");
    setModal("");

    notify("Logged out successfully.");
  }

  // SAVE PROFILE SETTINGS
  async function saveProfile() {
    if (!user || !name.trim()) {
      notify("Please enter your name.");
      return;
    }

    const { data, error } = await supabase
      .from("profiles")
      .upsert({
        id: user.id,
        full_name: name.trim(),
        theme,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return notify(error.message);

    setProfile(data);
    notify("Settings saved successfully.");
  }

  // CREATE OR UPDATE TASK
  async function saveTask() {
    if (!taskTitle.trim()) {
      notify("Enter a task title.");
      return;
    }

    const task = {
      user_id: user.id,
      title: taskTitle.trim(),
      due_date: taskDate || null
    };

    let result;

    if (editing) {
      result = await supabase
        .from("tasks")
        .update(task)
        .eq("id", editing.id)
        .eq("user_id", user.id)
        .select()
        .single();
    } else {
      result = await supabase
        .from("tasks")
        .insert(task)
        .select()
        .single();
    }

    if (result.error) return notify(result.error.message);

    if (editing) {
      setTasks(old =>
        old.map(t => t.id === editing.id ? result.data : t)
      );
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
    const { data, error } = await supabase
      .from("tasks")
      .update({ completed: !task.completed })
      .eq("id", task.id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (error) return notify(error.message);

    setTasks(old =>
      old.map(t => t.id === task.id ? data : t)
    );
  }

  // DELETE TASK
  async function deleteTask(id) {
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

  // EDIT TASK
  function editTask(task) {
    setEditing(task);
    setTaskTitle(task.title);
    setTaskDate(task.due_date || "");
    setModal("task");
  }

  // ==================================================
  // CAMPUSIQ AI ASSISTANT
  // ==================================================

  async function sendAIMessage(e) {
    e.preventDefault();

    const question = aiInput.trim();

    if (!question || aiBusy) return;

    const previousHistory = aiMessages;

    setAiMessages(old => [
      ...old,
      {
        role: "user",
        text: question
      }
    ]);

    setAiInput("");
    setAiBusy(true);

    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: question,
          history: previousHistory
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "AI service request failed."
        );
      }

      if (!data.reply) {
        throw new Error("AI returned an empty response.");
      }

      setAiMessages(old => [
        ...old,
        {
          role: "assistant",
          text: data.reply
        }
      ]);

    } catch (error) {
      notify(error.message);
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

  const completed = tasks.filter(t => t.completed).length;

  const progress = tasks.length
    ? Math.round(completed / tasks.length * 100)
    : 0;

  // LOADING SCREEN
  if (loading) {
    return (
      <div className="loading">
        Loading CAMPUSIQ...
      </div>
    );
  }

  // AUTHENTICATION AND PASSWORD RECOVERY SCREENS
  if (authView === "reset") {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="brand">✦ CAMPUSIQ</div>
          <h1>Set a new password.</h1>
          <p>Choose a new password for your CAMPUSIQ account.</p>
          <label>New password</label>
          <input type="password" autoComplete="new-password" value={newPassword}
            onChange={e => setNewPassword(e.target.value)} placeholder="At least 6 characters" />
          <label>Confirm new password</label>
          <input type="password" autoComplete="new-password" value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)} placeholder="Re-enter new password" />
          <button onClick={updatePassword} disabled={authBusy}>
            {authBusy ? "Updating..." : "Update password"}
          </button>
          <button className="secondary" onClick={() => {
            setAuthView("signin");
            window.history.replaceState({}, "", "/");
          }}>Back to sign in</button>
        </div>
        {notice && <div className="toast">{notice}</div>}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="brand">✦ CAMPUSIQ</div>
          {authView === "forgot" ? (
            <>
              <h1>Reset your password.</h1>
              <p>Enter your account email and we will send a recovery link.</p>
              <label>Email address</label>
              <input type="email" autoComplete="email" value={email}
                onChange={e => setEmail(e.target.value)} placeholder="student@example.com" />
              <button onClick={sendPasswordReset} disabled={authBusy}>
                {authBusy ? "Sending..." : "Send reset link"}
              </button>
              <button className="secondary" onClick={() => setAuthView("signin")}>Back to sign in</button>
            </>
          ) : (
            <>
              <h1>Your university, organized.</h1>
              <p>One intelligent workspace for your academic life.</p>
              <label>Full name</label>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Your full name" autoComplete="name" />
              <label>Email address</label>
              <input type="email" autoComplete="email" value={email}
                onChange={e => setEmail(e.target.value)} placeholder="student@example.com" />
              <label>Password</label>
              <input type="password" autoComplete={authView === "signup" ? "new-password" : "current-password"}
                value={password} onChange={e => setPassword(e.target.value)}
                placeholder="Enter password" onKeyDown={e => { if (e.key === "Enter") authenticate(authView); }} />
              <button onClick={() => authenticate("signin")} disabled={loading}>Sign in</button>
              <button className="secondary" onClick={() => authenticate("signup")} disabled={loading}>Create account</button>
              <button type="button" className="text-button" onClick={() => setAuthView("forgot")}>Forgot password?</button>
            </>
          )}
        </div>
        {notice && <div className="toast">{notice}</div>}
      </div>
    );
  }

  // MAIN APPLICATION
  return (
    <div className="app">

      <aside className="sidebar">

        <div className="brand">✦ CAMPUSIQ</div>

        <p className="nav-label">WORKSPACE</p>

        {[
          ["Dashboard", "⌂"],
          ["My Planner", "▤"],
          ["Study Materials", "▣"],
          ["AI Study", "✧"]
        ].map(([item, symbol]) => (
          <button
            key={item}
            className={
              page === item ? "nav active" : "nav"
            }
            onClick={() => setPage(item)}
          >
            <span>{symbol}</span>
            {item}
          </button>
        ))}

        <div className="sidebar-bottom">

          <button
            className="nav"
            onClick={() => setModal("settings")}
          >
            ⚙ Settings
          </button>

          <button
            className="nav"
            onClick={() => setModal("account")}
          >
            ◉ Account
          </button>

        </div>
      </aside>

      <main className="main">

        <header className="topbar">

          <div>
            <span className="muted">
              YOUR UNIVERSITY WORKSPACE
            </span>
            <h3>{page}</h3>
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

              <span className="eyebrow">
                YOUR PERSONAL STUDY COMMAND CENTRE
              </span>

              <h1>
                Less chaos.
                <br />
                <span>More clarity.</span>
              </h1>

              <p>
                Turn your lectures, deadlines and goals
                into a plan you can actually follow.
              </p>

              <button
                onClick={() => setPage("My Planner")}
              >
                Build my study plan →
              </button>

            </section>

            <section className="stats">

              <div className="stat">
                <span>TASKS COMPLETED</span>
                <h2>{completed}/{tasks.length}</h2>
                <p>{progress}% of your task list</p>
              </div>

              <div className="stat">
                <span>STUDY MATERIALS</span>
                <h2>0 files</h2>
                <p>Organize your study resources</p>
              </div>

              <div className="stat">
                <span>FOCUS SESSION</span>
                <h2>25 min</h2>
                <p>One focused session at a time</p>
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
                  + Add task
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
                <p>Manage your academic tasks.</p>
              </div>

              <button
                onClick={() => {
                  setEditing(null);
                  setTaskTitle("");
                  setTaskDate("");
                  setModal("task");
                }}
              >
                + New task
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
          <section className="panel">

            <h2>Study Materials</h2>

            <p>Your material management workspace.</p>

            <p className="muted">
              File uploads and storage are not configured yet.
            </p>

          </section>
        )}

        {/* REAL AI STUDY ASSISTANT */}

        {page === "AI Study" && (
          <section className="panel ai-panel">

            <div className="section-heading">

              <div>
                <h2>✦ CAMPUSIQ AI Study Assistant</h2>
                <p>
                  Your personal academic AI assistant.
                </p>
              </div>

              <button
                className="secondary"
                onClick={startNewChat}
                disabled={aiBusy}
              >
                + New chat
              </button>

            </div>

            <div className="ai-welcome">

              <h2>What are we studying today?</h2>

              <p>
                Ask questions, understand difficult concepts,
                solve problems or prepare for examinations.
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
                    Start by asking an academic question.
                    Your conversation will appear here.
                  </p>
                </div>
              )}

              {aiMessages.map((msg, index) => (
                <div
                  key={index}
                  className={`ai-message ${msg.role}`}
                >

                  <strong>
                    {msg.role === "user"
                      ? "You"
                      : "✦ CAMPUSIQ AI"}
                  </strong>

                  <p>{msg.text}</p>

                </div>
              ))}

              {aiBusy && (
                <div className="ai-message assistant">

                  <strong>✦ CAMPUSIQ AI</strong>

                  <p>
                    Thinking and preparing your answer...
                  </p>

                </div>
              )}

            </div>

            <form
              className="ai-input-area"
              onSubmit={sendAIMessage}
            >

              <input
                value={aiInput}
                onChange={e => setAiInput(e.target.value)}
                placeholder="Ask CAMPUSIQ anything..."
                disabled={aiBusy}
              />

              <button
                type="submit"
                disabled={aiBusy || !aiInput.trim()}
              >
                {aiBusy ? "Thinking..." : "Send ↑"}
              </button>

            </form>

            <p className="muted ai-disclaimer">
              AI-generated answers may contain errors.
              Verify important academic information.
            </p>

          </section>
        )}

      </main>

      {/* MODALS */}

      {modal && (
        <div
          className="overlay"
          onMouseDown={e => {
            if (e.target === e.currentTarget) {
              setModal("");
            }
          }}
        >

          <div className="modal">

            <button
              className="close"
              onClick={() => setModal("")}
            >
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

                <p className="muted">
                  Account ID: {user.id.slice(0, 8)}...
                </p>

                <button
                  className="danger"
                  onClick={logout}
                >
                  Sign out
                </button>

              </>
            )}

            {modal === "settings" && (
              <>

                <h2>Settings</h2>

                <label>Display name</label>

                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                />

                <label>Appearance</label>

                <select
                  value={theme}
                  onChange={e => setTheme(e.target.value)}
                >
                  <option value="light">Light mode</option>
                  <option value="dark">Dark mode</option>
                </select>

                <button onClick={saveProfile}>
                  Save settings
                </button>

              </>
            )}

            {modal === "task" && (
              <>

                <h2>
                  {editing ? "Edit task" : "Create task"}
                </h2>

                <label>Task title</label>

                <input
                  value={taskTitle}
                  onChange={e => setTaskTitle(e.target.value)}
                  placeholder="e.g. Complete assignment"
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

function TaskList({
  tasks,
  toggleTask,
  editTask,
  deleteTask
}) {
  if (!tasks.length) {
    return (
      <p className="empty">
        No tasks yet. Add your first task.
      </p>
    );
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

            <strong className={task.completed ? "done" : ""}>
              {task.title}
            </strong>

            <small>
              {task.due_date || "No deadline"}
            </small>

          </div>

          <button
            className="icon-btn"
            onClick={() => editTask(task)}
          >
            ✎
          </button>

          <button
            className="icon-btn"
            onClick={() => deleteTask(task.id)}
          >
            ✕
          </button>

        </div>
      ))}

    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);