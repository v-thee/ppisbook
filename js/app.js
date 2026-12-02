// PPISBOOK shared helpers: loader, logo, icons, navbar, notifications, toast, session guard.
const PPIS = (() => {
  const LOGO_PATH = "assets/images/ppisbook-logo.png";
  const P = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    friends: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5 0 4.5 1.8 4.5 5"/>',
    watch: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 9l5 3-5 3z"/>',
    market: '<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0"/><path d="M5 12v8h14v-8"/>',
    groups: '<circle cx="12" cy="8" r="3"/><circle cx="5" cy="10" r="2.2"/><circle cx="19" cy="10" r="2.2"/><path d="M6.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/>',
    gaming: '<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 10v4M5 12h4"/><circle cx="16" cy="11" r=".8"/><circle cx="18" cy="13.5" r=".8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    msg: '<path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 20.5l1.5-5.3A8.5 8.5 0 1 1 21 11.5z"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    like: '<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7c1.5 0 2.5 1 2.5 2.5V9H19a2 2 0 0 1 2 2.3l-1 6.5A2 2 0 0 1 18 20H7"/>',
    comment: '<path d="M20 12a8 8 0 0 1-11.5 7.2L4 20l1-4A8 8 0 1 1 20 12z"/>',
    share: '<path d="M14 4l7 6-7 6v-4c-5 0-8 1.5-10 6 .5-6 4-9 10-9z"/>',
    photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="3"/><path d="M16 10l5-3v10l-5-3z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-6 8-6s8 2 8 6"/>',
    out: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 8l4 4-4 4M19 12H9"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    memories: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
    saved: '<path d="M6 4h12v17l-6-4-6 4z"/>',
    pages: '<path d="M5 21V4M5 5h13l-2 4 2 4H5"/>',
    events: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    check: '<path d="M5 12l4.5 4.5L19 7"/>',
    send: '<path d="M4 12l16-8-6 16-3-7z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    heart: '<path d="M12 20.5C5 15.5 3.5 12.5 3.5 9.8c0-2.4 1.9-4.3 4.3-4.3 1.6 0 3.2.9 4.2 2.4 1-1.5 2.6-2.4 4.2-2.4 2.4 0 4.3 1.9 4.3 4.3 0 2.7-1.5 5.7-8.5 10.7z"/>',
    userplus: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M19 8v6M16 11h6"/>',
  };
  const ic = (n, s = 24) => `<svg class="ic" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ""}</svg>`;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function timeAgo(iso) {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "Just now";
    if (s < 3600) return Math.floor(s / 60) + "m";
    if (s < 86400) return Math.floor(s / 3600) + "h";
    if (s < 604800) return Math.floor(s / 86400) + "d";
    return new Date(iso).toLocaleDateString();
  }

  function toast(msg, type = "") {
    let root = document.getElementById("toast-root");
    if (!root) { root = document.createElement("div"); root.id = "toast-root"; document.body.appendChild(root); }
    const t = document.createElement("div");
    t.className = "toast " + type; t.textContent = msg; root.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  const fallbackLogo = () =>
    '<span class="logo-fallback"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="#330072"/><path d="M10 34c5-3 9-3 14 0 5-3 9-3 14 0V15c-5-3-9-3-14 0-5-3-9-3-14 0z" fill="#fff" opacity=".22"/><path d="M17 36V12h9a7 7 0 0 1 0 14h-4" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg><b>PPISBOOK</b></span>';

  function mountLogos() {
    document.querySelectorAll("[data-logo]").forEach((el) => {
      el.classList.add("logo");
      const img = new Image();
      img.className = "logo-img"; img.alt = "PPISBOOK"; img.src = LOGO_PATH;
      img.onerror = () => { el.innerHTML = fallbackLogo(); };
      el.innerHTML = ""; el.appendChild(img);
    });
  }

  function avatarHTML(p, cls = "") {
    const size = cls.includes("avatar-lg") ? 56 : cls.includes("avatar-sm") ? 32 : cls.includes("avatar-xs") ? 28 : 40;
    const ch = (p?.full_name || p?.name || "?").trim().charAt(0).toUpperCase();
    if (p?.avatar_url) return `<img class="avatar ${cls}" src="${esc(p.avatar_url)}" alt="" loading="lazy" data-ch="${esc(ch)}" data-size="${size}" onerror="PPIS.avFail(this)">`;
    return `<span class="avatar-initial ${cls}" style="width:${size}px;height:${size}px;font-size:${size * .45}px">${esc(ch)}</span>`;
  }
  function avFail(img) {
    const s = document.createElement("span"), z = +img.dataset.size || 40;
    s.className = "avatar-initial"; s.style.cssText = `width:${z}px;height:${z}px;font-size:${z * .45}px`;
    s.textContent = img.dataset.ch || "?"; img.replaceWith(s);
  }

  function hideLoader(minMs = 1700) {
    const l = document.getElementById("loader"); if (!l) return;
    const wait = Math.max(0, minMs - (performance.now() - (window.__t0 || 0)));
    setTimeout(() => { l.classList.add("done"); setTimeout(() => l.remove(), 700); }, wait);
  }

  async function getProfile(uid) {
    const { data } = await sb.from("profiles").select("*").eq("id", uid).maybeSingle();
    return data;
  }

  const TABS = [["home", "Home"], ["friends", "Friends"], ["watch", "Watch"], ["marketplace", "Marketplace", "market"], ["groups", "Groups"], ["gaming", "Gaming"]];

  function renderNavbar(profile, active) {
    const el = document.getElementById("navbar"); if (!el) return;
    const tabs = TABS.map(([k, t, i]) => `<a class="nav-link ${active === k ? "active" : ""}" href="${k === "home" ? "index.html" : k === "friends" ? "friends.html" : "index.html?tab=" + k}" title="${t}" aria-label="${t}">${ic(i || k, 26)}</a>`).join("");
    el.innerHTML = `
      <div class="nav-left">
        <a href="index.html" data-logo></a>
        <form class="search" id="search-form" role="search"><span class="search-ic">${ic("search", 18)}</span><input id="search-input" type="search" placeholder="Search PPISBOOK" autocomplete="off"></form>
      </div>
      <nav class="nav-center">${tabs}</nav>
      <div class="nav-right">
        <a class="pill" id="create-btn" href="index.html?compose=1" title="Create post">${ic("plus", 20)}<span>Create</span></a>
        <a class="icon-btn ${active === "messages" ? "on" : ""}" href="messages.html" title="Messenger" aria-label="Messenger">${ic("msg", 22)}<span class="badge hidden" id="msg-badge"></span></a>
        <div class="menu-wrap">
          <button class="icon-btn" id="notif-btn" title="Notifications" aria-label="Notifications">${ic("bell", 22)}<span class="badge hidden" id="notif-badge"></span></button>
          <div class="dropdown wide" id="notif-menu"><h4>Notifications</h4><div id="notif-list"><p class="muted pad">No notifications yet.</p></div></div>
        </div>
        <div class="menu-wrap">
          <button class="icon-btn me" id="menu-btn" aria-label="Account menu">${avatarHTML(profile, "avatar-sm")}</button>
          <div class="dropdown" id="menu">
            <div class="who">${avatarHTML(profile)}<div><b>${esc(profile?.full_name)}</b><small>@${esc(profile?.username)}</small></div></div>
            <a href="profile.html?u=${encodeURIComponent(profile?.username || "")}">${ic("user", 20)} My profile</a>
            <a href="friends.html">${ic("friends", 20)} Friends</a>
            <a href="settings.html">${ic("settings", 20)} Settings</a>
            <button id="logout-btn">${ic("out", 20)} Log out</button>
          </div>
        </div>
      </div>`;
    mountLogos();
    const toggle = (btnId, menuId) => document.getElementById(btnId).addEventListener("click", (e) => {
      e.stopPropagation();
      const m = document.getElementById(menuId), was = m.classList.contains("open");
      document.querySelectorAll(".dropdown.open").forEach((d) => d.classList.remove("open"));
      if (!was) m.classList.add("open");
    });
    toggle("menu-btn", "menu"); toggle("notif-btn", "notif-menu");
    document.addEventListener("click", (e) => { if (!e.target.closest(".dropdown")) document.querySelectorAll(".dropdown.open").forEach((d) => d.classList.remove("open")); });
    document.getElementById("logout-btn").onclick = async () => { await sb.auth.signOut(); location.href = "login.html"; };
    const input = document.getElementById("search-input");
    input.value = new URLSearchParams(location.search).get("q") || "";
    document.getElementById("search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!document.getElementById("feed-list")) location.href = "index.html?q=" + encodeURIComponent(input.value.trim());
    });
  }

  const NOTIF_TEXT = { friend_request: "sent you a friend request", friend_accept: "accepted your friend request", reaction: "reacted to your post", comment: "commented on your post", message: "sent you a message", follow: "started following you" };
  function setupNotifications(user) {
    const badge = document.getElementById("notif-badge"), list = document.getElementById("notif-list");
    async function load() {
      const { data } = await sb.from("notifications").select("*, actor:profiles!actor_id(full_name,avatar_url,username)")
        .eq("user_id", user.id).order("created_at", { ascending: false }).limit(20);
      const rows = data || [], unread = rows.filter((n) => !n.is_read).length;
      badge.textContent = unread; badge.classList.toggle("hidden", !unread);
      list.innerHTML = rows.length ? rows.map((n) => `<div class="notif ${n.is_read ? "" : "unread"}">${avatarHTML(n.actor)}<div><b>${esc(n.actor?.full_name)}</b> ${NOTIF_TEXT[n.type] || ""}<small>${timeAgo(n.created_at)}</small></div></div>`).join("") : '<p class="muted pad">No notifications yet.</p>';
    }
    document.getElementById("notif-btn").addEventListener("click", async () => {
      await sb.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
      setTimeout(() => badge.classList.add("hidden"), 50);
    });
    load();
    sb.channel("notif-" + user.id).on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, load).subscribe();
  }

  let _uid = null;
  async function refreshMsgBadge() {
    const b = document.getElementById("msg-badge"); if (!b || !_uid) return;
    const { data: count } = await sb.rpc("unread_message_count");
    b.textContent = count > 99 ? "99+" : count || ""; b.classList.toggle("hidden", !count);
  }
  function setupMsgBadge(user) {
    _uid = user.id; refreshMsgBadge();
    sb.channel("badge-" + user.id).on("postgres_changes", { event: "*", schema: "public", table: "messages" }, refreshMsgBadge).subscribe();
  }

  async function initProtected(active) {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { location.replace("login.html"); return new Promise(() => {}); }
    let profile = await getProfile(session.user.id);
    if (!profile) {
      const m = session.user.user_metadata || {}, base = session.user.email.split("@")[0];
      await sb.from("profiles").insert({ id: session.user.id, email: session.user.email, full_name: m.full_name || base, username: (m.username || base).toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 20) || "user" + Date.now().toString().slice(-6) });
      profile = await getProfile(session.user.id);
    }
    sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") location.replace("login.html"); });
    renderNavbar(profile, active);
    setupNotifications(session.user);
    setupMsgBadge(session.user);
    return { user: session.user, profile };
  }

  return { refreshMsgBadge, esc, ic, timeAgo, toast, mountLogos, avatarHTML, avFail, hideLoader, getProfile, renderNavbar, initProtected };
})();
window.__t0 = performance.now();
document.addEventListener("DOMContentLoaded", PPIS.mountLogos);