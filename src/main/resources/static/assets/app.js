(() => {
  const AUTH_KEY = "todo_rest_basic_auth_v1";

  const $ = (sel) => document.querySelector(sel);
  const setHidden = (el, hidden) => {
    if (!el) return;
    el.hidden = !!hidden;
  };

  const getAuth = () => {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const setAuth = (username, password) => {
    const token = btoa(`${username}:${password}`);
    localStorage.setItem(AUTH_KEY, JSON.stringify({ username, token }));
  };

  const clearAuth = () => localStorage.removeItem(AUTH_KEY);

  const authHeader = () => {
    const auth = getAuth();
    return auth?.token ? { Authorization: `Basic ${auth.token}` } : {};
  };

  const api = async (path, opts = {}) => {
    const res = await fetch(path, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        ...authHeader(),
        ...(opts.headers || {}),
      },
    });

    const isJson = res.headers.get("content-type")?.includes("application/json");
    const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => "");

    if (!res.ok) {
      const msg =
        (payload && (payload.message || payload.error || payload.detail)) ||
        (typeof payload === "string" && payload) ||
        `Error (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }

    return payload;
  };

  const flash = (message, type = "ok") => {
    const el = $("#flash");
    if (!el) return;
    el.classList.remove("is-ok", "is-error");
    el.classList.add(type === "error" ? "is-error" : "is-ok");
    el.textContent = message;
    el.hidden = false;
    window.clearTimeout(flash._t);
    flash._t = window.setTimeout(() => {
      el.hidden = true;
    }, 2800);
  };

  const formatDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" }).format(d);
  };

  const startIndex = () => {
    const tabs = document.querySelectorAll("[data-tab]");
    const loginForm = $("#login-form");
    const registerForm = $("#register-form");
    const goDash = $("#go-dashboard");

    const switchTo = (tab) => {
      tabs.forEach((t) => t.classList.toggle("is-active", t.dataset.tab === tab));
      setHidden(loginForm, tab !== "login");
      setHidden(registerForm, tab !== "register");

      const url = new URL(window.location.href);
      url.hash = tab === "register" ? "#register" : "#login";
      history.replaceState(null, "", url.toString());
    };

    tabs.forEach((btn) => btn.addEventListener("click", () => switchTo(btn.dataset.tab)));


    switchTo(window.location.hash === "#register" ? "register" : "login");


    if (goDash) {
      const auth = getAuth();
      if (!auth) goDash.style.display = "none";
    }

    loginForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(loginForm);
      const username = (fd.get("username") || "").toString().trim();
      const password = (fd.get("password") || "").toString();
      if (!username || !password) return flash("Completa usuario y contraseña.", "error");

      setAuth(username, password);
      try {
        await api("/auth/me");
        window.location.assign("/dashboard.html");
      } catch {
        clearAuth();
        flash("Credenciales incorrectas.", "error");
      }
    });

    registerForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(registerForm);
      const username = (fd.get("username") || "").toString().trim();
      const email = (fd.get("email") || "").toString().trim();
      const password = (fd.get("password") || "").toString();
      if (!username || !email || !password) return flash("Rellena todos los campos.", "error");

      try {
        await api("/auth/register", {
          method: "POST",
          body: JSON.stringify({ username, email, password }),
        });
        flash("Cuenta creada. Ya puedes iniciar sesión.", "ok");
        switchTo("login");
        loginForm?.querySelector("input[name='username']")?.focus();
      } catch (err) {
        flash(err.message || "No se pudo registrar.", "error");
      }
    });
  };

  const startDashboard = async () => {
    const auth = getAuth();
    if (!auth) return window.location.replace("/index.html#login");

    const userPill = $("#user-pill");
    const taskForm = $("#task-form");
    const tasksEl = $("#tasks");
    const emptyEl = $("#empty");
    const refreshBtn = $("#refresh");
    const logoutBtn = $("#logout");

    const sTotal = $("#s-total");
    const sSoon = $("#s-soon");
    const sOverdue = $("#s-overdue");

    const now = () => new Date();
    const isOverdue = (deadlineIso) => deadlineIso && new Date(deadlineIso).getTime() < now().getTime();
    const isSoon = (deadlineIso) => {
      if (!deadlineIso) return false;
      const ms = new Date(deadlineIso).getTime() - now().getTime();
      return ms >= 0 && ms <= 1000 * 60 * 60 * 72;
    };

    const renderStats = (tasks) => {
      const total = tasks.length;
      const overdue = tasks.filter((t) => isOverdue(t.deadline)).length;
      const soon = tasks.filter((t) => isSoon(t.deadline)).length;
      if (sTotal) sTotal.textContent = `${total}`;
      if (sSoon) sSoon.textContent = `${soon}`;
      if (sOverdue) sOverdue.textContent = `${overdue}`;
    };

    const renderTasks = (tasks) => {
      tasksEl.innerHTML = "";
      setHidden(emptyEl, tasks.length !== 0);

      tasks.forEach((t) => {
        const overdue = isOverdue(t.deadline);
        const soon = !overdue && isSoon(t.deadline);
        const barClass = overdue ? "bar overdue" : soon ? "bar soon" : "bar";

        const el = document.createElement("article");
        el.className = "task";
        el.innerHTML = `
          <div class="${barClass}"></div>
          <div>
            <h3></h3>
            <p></p>
            <div class="meta">
              <span class="chip">⏳ ${formatDate(t.deadline)}</span>
              ${overdue ? `<span class="chip danger">Vencida</span>` : ""}
              ${soon ? `<span class="chip">Próxima</span>` : ""}
            </div>
          </div>
          <div style="padding: 10px 12px 10px 0; display:flex; align-items:start; gap:8px;">
            <button class="btn" type="button" data-del="${t.id}">Eliminar</button>
          </div>
        `;
        el.querySelector("h3").textContent = t.title || "(Sin título)";
        el.querySelector("p").textContent = t.description || "";
        tasksEl.appendChild(el);
      });
    };

    const loadMe = async () => {
      try {
        const me = await api("/auth/me");
        if (userPill) userPill.textContent = `@${me.username}`;
      } catch {
        clearAuth();
        window.location.replace("/index.html#login");
      }
    };

    const loadTasks = async () => {
      try {
        const list = await api("/task/");
        const tasks = Array.isArray(list) ? list : [];
        tasks.sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
        renderTasks(tasks);
        renderStats(tasks);
      } catch (err) {
        if (err.status === 404) {
          renderTasks([]);
          renderStats([]);
          return;
        }
        flash(err.message || "No se pudo cargar la lista.", "error");
      }
    };

    tasksEl?.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-del]");
      if (!btn) return;
      const id = btn.getAttribute("data-del");
      try {
        await api(`/task/${encodeURIComponent(id)}`, { method: "DELETE" });
        flash("Tarea eliminada.", "ok");
        await loadTasks();
      } catch (err) {
        flash(err.message || "No se pudo eliminar.", "error");
      }
    });

    taskForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(taskForm);
      const title = (fd.get("title") || "").toString().trim();
      const description = (fd.get("description") || "").toString().trim();
      const deadlineDate = (fd.get("deadline") || "").toString();
      if (!title || !description || !deadlineDate) return flash("Completa título, descripción y fecha.", "error");

      const deadline = `${deadlineDate}T23:59:00`;
      try {
        await api("/task/", {
          method: "POST",
          body: JSON.stringify({ title, description, deadline }),
        });
        taskForm.reset();
        flash("Tarea creada.", "ok");
        await loadTasks();
      } catch (err) {
        flash(err.message || "No se pudo crear la tarea.", "error");
      }
    });

    refreshBtn?.addEventListener("click", loadTasks);
    logoutBtn?.addEventListener("click", () => {
      clearAuth();
      window.location.replace("/index.html#login");
    });

    await loadMe();
    await loadTasks();
  };

  const path = window.location.pathname;
  if (path.endsWith("/dashboard.html")) startDashboard();
  else startIndex();
  
})();



