// Messenger: 1-to-1 + group chats, reply / edit / unsend / delete-for-you / react, attachments, realtime.
(async function () {
  const { user, profile } = await PPIS.initProtected("messages");
  const { esc, ic, toast, avatarHTML, timeAgo } = PPIS;
  const $ = (id) => document.getElementById(id);

  const I = {
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.2c.9 1.3 2 1.9 3.5 1.9s2.6-.6 3.5-1.9"/><path d="M9 9.8h.01M15 9.8h.01" stroke-width="2.6"/>',
    reply: '<path d="M9.5 6L4 11.5 9.5 17"/><path d="M4 11.5h9a7 7 0 0 1 7 7V19"/>',
    dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
    edit: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01" stroke-width="2.6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    compose: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  };
  const svg = (n, s = 18) => `<svg class="ic" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

  // static icons
  $("new-chat").innerHTML = svg("compose", 22); $("new-group").innerHTML = ic("groups", 22);
  $("back-btn").innerHTML = svg("back", 22); $("info-btn").innerHTML = svg("info", 22);
  ["new-close", "g-close", "i-close"].forEach((id) => ($(id).innerHTML = ic("close", 18)));
  $("att-img").innerHTML = `<span class="t-photo">${ic("photo", 24)}</span>`;
  $("att-vid").innerHTML = `<span class="t-video">${ic("video", 24)}</span>`;
  $("send-btn").innerHTML = ic("send", 18);
  $("chat-empty").innerHTML = `${ic("msg", 54)}<h3>Your messages</h3><p>Select a chat, or start a new message or group chat.</p>`;

  let convs = [], active = null, msgs = [], pending = [], ctx = null, pop = null;
  const urlCache = new Map(), notifiedAt = new Map(), lastPeople = new Map();
  const convById = (id) => convs.find((c) => c.id === id);
  const first = (n) => String(n || "").split(" ")[0] || "Someone";
  const cvName = (c) => (c.is_group ? c.name || c.members.map((m) => first(m.full_name)).join(", ") : c.other?.full_name || "Unknown");
  const hhmm = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const dayLabel = (iso) => {
    const d = new Date(iso), t = new Date(), y = new Date(Date.now() - 864e5);
    if (d.toDateString() === t.toDateString()) return "Today";
    if (d.toDateString() === y.toDateString()) return "Yesterday";
    return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  };
  const personOf = (uid) => (uid === user.id ? profile : convById(active)?.members.find((m) => m.id === uid));
  const nameOf = (uid) => (uid === user.id ? "You" : personOf(uid)?.full_name || "Someone");
  const snippet = (m) => (m.deleted_at ? "Message unsent" : m.content || (m.media_type === "video" ? "Video" : "Photo"));
  function preview(c) {
    const m = c.last; if (!m) return "Say hi 👋";
    const mine = m.sender_id === user.id;
    if (m.deleted_at) return mine ? "You unsent a message" : "A message was unsent";
    const who = mine ? "You: " : c.is_group ? first(c.members.find((x) => x.id === m.sender_id)?.full_name) + ": " : "";
    return who + (m.content || (m.media_type === "video" ? "Sent a video" : "Sent a photo"));
  }

  /* ---------- Conversation list ---------- */
  async function loadConvs() {
    const { data: mine, error } = await sb.from("conversation_participants")
      .select("conversation_id,last_read_at,conversations(updated_at,is_group,name,created_by)").eq("user_id", user.id);
    if (error) { toast("Could not load chats: " + error.message, "error"); return; }
    const ids = mine.map((m) => m.conversation_id);
    if (!ids.length) { convs = []; renderConvs(); return; }
    const [{ data: parts }, { data: ms }] = await Promise.all([
      sb.from("conversation_participants").select("conversation_id,profiles(id,username,full_name,avatar_url)").in("conversation_id", ids).neq("user_id", user.id),
      sb.from("messages").select("id,conversation_id,sender_id,content,media_type,created_at,deleted_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(400),
    ]);
    convs = mine.map((m) => {
      const cid = m.conversation_id, info = m.conversations || {};
      const members = (parts || []).filter((p) => p.conversation_id === cid).map((p) => p.profiles).filter(Boolean);
      const cm = (ms || []).filter((x) => x.conversation_id === cid);
      return { id: cid, is_group: !!info.is_group, name: info.name, created_by: info.created_by, members, other: members[0], last: cm[0] || null,
        unread: cid === active ? 0 : cm.filter((x) => x.sender_id !== user.id && !x.deleted_at && x.created_at > m.last_read_at).length,
        updated: cm[0]?.created_at || info.updated_at || "" };
    }).filter((c) => c.is_group || c.other).sort((a, b) => b.updated.localeCompare(a.updated));
    renderConvs();
    if (active) { if (convById(active)) refreshHead(); else closeChat(); }
  }
  function renderConvs() {
    const q = $("conv-search").value.trim().toLowerCase();
    const items = convs.filter((c) => !q || cvName(c).toLowerCase().includes(q));
    $("conv-list").innerHTML = items.length ? items.map((c) => `
      <button class="conv ${c.id === active ? "on" : ""} ${c.unread ? "unread" : ""}" data-id="${c.id}">
        ${c.is_group ? `<span class="g-av">${ic("groups", 26)}</span>` : avatarHTML(c.other, "avatar-lg")}
        <div class="meta"><b>${esc(cvName(c))}</b><span class="cv-prev"><span class="t">${esc(preview(c))}</span>${c.last ? `<span class="tm">· ${timeAgo(c.last.created_at)}</span>` : ""}</span></div>
        ${c.unread ? '<span class="udot" title="Unread"></span>' : ""}
      </button>`).join("")
      : `<div class="list-empty">${q ? "No chats match your search." : "No chats yet. Start a new message or a group chat."}</div>`;
  }
  function refreshHead() {
    const c = convById(active); if (!c) return;
    $("chat-who").innerHTML = c.is_group
      ? `<span class="g-av sm">${ic("groups", 22)}</span><div><b>${esc(cvName(c))}</b><small>${c.members.length + 1} members</small></div>`
      : `<a href="profile.html?u=${encodeURIComponent(c.other.username)}">${avatarHTML(c.other)}<div><b>${esc(c.other.full_name)}</b><small>@${esc(c.other.username)}</small></div></a>`;
    $("info-btn").classList.toggle("hidden", !c.is_group);
  }

  /* ---------- Messages ---------- */
  const norm = (m) => { m.reactions = m.message_reactions || m.reactions || []; m.hidden = (m.message_hidden || []).some((h) => h.user_id === user.id); return m; };
  async function signed(path) {
    if (urlCache.has(path)) return urlCache.get(path);
    const { data, error } = await sb.storage.from("message-attachments").createSignedUrl(path, 3600);
    if (error || !data) return null;
    urlCache.set(path, data.signedUrl); return data.signedUrl;
  }
  async function hydrateMedia() {
    for (const el of document.querySelectorAll("#msgs .m-media[data-path]")) {
      const url = await signed(el.dataset.path), type = el.dataset.type;
      if (!el.isConnected) continue;
      el.removeAttribute("data-path");
      el.innerHTML = !url ? '<div class="fail">Attachment unavailable</div>'
        : type === "video" ? `<video src="${esc(url)}" controls preload="metadata" playsinline></video>`
        : `<a href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" alt="Photo"></a>`;
      const box = $("msgs"); if (box.dataset.stick === "1") box.scrollTop = box.scrollHeight;
    }
  }
  function refLabel(m, refm) {
    const mine = m.sender_id === user.id, a = mine ? "You" : first(nameOf(m.sender_id));
    if (!refm) return `${a} replied to a message`;
    const self = refm.sender_id === m.sender_id;
    const b = self ? (mine ? "yourself" : "themself") : refm.sender_id === user.id ? "you" : first(nameOf(refm.sender_id));
    return `${a} replied to ${b}`;
  }
  function msgHTML(m, pos, startRun, endRun, c) {
    const mine = m.sender_id === user.id;
    const sender = mine ? null : c.is_group ? c.members.find((x) => x.id === m.sender_id) : c.other;
    const av = mine ? "" : endRun ? avatarHTML(sender || { full_name: "?" }, "avatar-xs") : '<span class="sp"></span>';
    const nameLine = c.is_group && !mine && startRun ? `<span class="sname">${esc(sender?.full_name || "Member")}</span>` : "";
    let inner = "", acts = "", quote = "", chips = "";
    if (m.deleted_at) {
      inner = `<div class="bub gone">${mine ? "You unsent a message" : esc(first(sender?.full_name)) + " unsent a message"}</div>`;
    } else {
      if (m.reply_to) {
        const refm = msgs.find((x) => x.id === m.reply_to);
        quote = `<div class="reply-ref">${svg("reply", 13)} ${esc(refLabel(m, refm))}</div><div class="quote" data-goto="${refm ? refm.id : ""}">${refm ? esc(snippet(refm)) : "Original message unavailable"}</div>`;
      }
      const body = m.media_path ? `<div class="m-media" data-path="${esc(m.media_path)}" data-type="${m.media_type}"><div class="ph"></div></div>` : "";
      const text = m.content ? `<div class="${m.media_path ? "cap" : ""}">${esc(m.content)}</div>` : "";
      inner = `<div class="bub ${m.media_path ? "media" : ""}" title="${esc(new Date(m.created_at).toLocaleString())}">${body}${text}${m.edited_at ? '<span class="edited">Edited</span>' : ""}</div>`;
      acts = `<div class="m-actions"><button type="button" data-a="react" title="React" aria-label="React">${svg("smile", 19)}</button><button type="button" data-a="reply" title="Reply" aria-label="Reply">${svg("reply", 18)}</button><button type="button" data-a="more" title="More" aria-label="More">${svg("dots", 18)}</button></div>`;
    }
    const rx = m.reactions || [];
    if (rx.length && !m.deleted_at) {
      const kinds = [...new Set(rx.map((r) => r.type))].slice(0, 3);
      const tip = rx.map((r) => `${nameOf(r.user_id)}: ${RX.LABEL[r.type] || r.type}`).join("\n");
      chips = `<div class="rx-chip" title="${esc(tip)}">${kinds.map((t) => RX.icon(t, 15)).join("")}${rx.length > 1 ? `<em>${rx.length}</em>` : ""}</div>`;
    }
    return `<div class="m ${mine ? "me" : "them"} ${pos} ${chips ? "has-rx" : ""}" data-id="${m.id}">${av}<div class="m-col">${nameLine}${quote}<div class="bwrap">${inner}${acts}${chips}</div></div></div>`;
  }
  function renderMsgs(forceBottom) {
    const box = $("msgs"), c = convById(active); if (!c) return;
    const near = forceBottom || box.scrollHeight - box.scrollTop - box.clientHeight < 140;
    const lastMine = [...msgs].reverse().find((m) => m.sender_id === user.id && !m.deleted_at);
    let html = "";
    msgs.forEach((m, i) => {
      const prev = msgs[i - 1], next = msgs[i + 1], t = new Date(m.created_at).getTime();
      const gap = !prev || t - new Date(prev.created_at).getTime() > 20 * 60000 || dayLabel(prev.created_at) !== dayLabel(m.created_at);
      if (gap) html += `<div class="day">${dayLabel(m.created_at)}, ${hhmm(m.created_at)}</div>`;
      const joinPrev = prev && !gap && prev.sender_id === m.sender_id && t - new Date(prev.created_at).getTime() < 5 * 60000;
      const joinNext = next && next.sender_id === m.sender_id && new Date(next.created_at).getTime() - t < 5 * 60000 && dayLabel(next.created_at) === dayLabel(m.created_at);
      const pos = !joinPrev && joinNext ? "first" : joinPrev && joinNext ? "mid" : joinPrev ? "last" : "solo";
      html += msgHTML(m, pos, !joinPrev, !joinNext, c);
      if (lastMine && m.id === lastMine.id) html += `<div class="status">${m.read_at ? "Seen" : "Sent"}</div>`;
    });
    pop = null;
    box.innerHTML = html || `<div class="list-empty">Say hi to ${esc(cvName(c))} 👋</div>`;
    box.dataset.stick = near ? "1" : "0";
    if (near) box.scrollTop = box.scrollHeight;
    hydrateMedia();
  }
  function appendMsg(m) {
    if (msgs.some((x) => x.id === m.id)) return;
    msgs.push(norm(m)); renderMsgs(m.sender_id === user.id);
  }
  async function markRead() {
    if (!active) return;
    await sb.rpc("mark_conversation_read", { cid: active });
    const c = convById(active); if (c) { c.unread = 0; renderConvs(); }
    PPIS.refreshMsgBadge?.();
  }
  async function openConv(id) {
    const c = convById(id); if (!c) return;
    active = id; msgs = []; pending = []; ctx = null; renderPending(); renderCtx();
    $("msgr").classList.add("chat-open"); $("chat-empty").classList.add("hidden"); $("chat").classList.remove("hidden");
    refreshHead();
    $("msgs").innerHTML = '<div class="list-empty">Loading…</div>';
    history.replaceState(null, "", "messages.html?c=" + id);
    renderConvs();
    const { data, error } = await sb.from("messages").select("*, message_reactions(user_id,type), message_hidden(user_id)")
      .eq("conversation_id", id).order("created_at", { ascending: true }).limit(300);
    if (active !== id) return;
    if (error) { toast("Could not load messages: " + error.message + " — did you run the Stage 6 SQL?", "error"); $("msgs").innerHTML = ""; return; }
    msgs = data.map(norm).filter((m) => !m.hidden);
    renderMsgs(true); markRead();
    if (matchMedia("(min-width: 801px)").matches) $("msg-input").focus();
  }
  function closeChat() {
    active = null; ctx = null; $("msgr").classList.remove("chat-open"); $("chat").classList.add("hidden"); $("chat-empty").classList.remove("hidden");
    history.replaceState(null, "", "messages.html"); renderConvs();
  }

  /* ---------- Message actions ---------- */
  function closePop() { document.querySelectorAll("#msgs .pop").forEach((p) => p.remove()); document.querySelectorAll("#msgs .m.pop-open").forEach((r) => r.classList.remove("pop-open")); pop = null; }
  function openPop(kind, row, m) {
    closePop();
    const mine = m.sender_id === user.id, bw = row.querySelector(".bwrap"), el = document.createElement("div");
    el.className = `pop ${kind} ${mine ? "r" : "l"}`;
    if (kind === "rxp") {
      const cur = m.reactions.find((r) => r.user_id === user.id)?.type;
      el.innerHTML = RX.TYPES.map((t) => `<button type="button" data-rxt="${t}" data-label="${RX.LABEL[t]}" aria-label="${RX.LABEL[t]}" ${cur === t ? 'style="transform:scale(1.15)"' : ""}>${RX.icon(t, 30)}</button>`).join("");
    } else {
      el.innerHTML = [
        mine && m.content ? `<button type="button" data-mi="edit">${svg("edit")} Edit message</button>` : "",
        m.content ? `<button type="button" data-mi="copy">${svg("copy")} Copy text</button>` : "",
        mine ? `<button type="button" data-mi="unsend" class="danger">${svg("undo")} Unsend for everyone</button>` : "",
        `<button type="button" data-mi="hide" class="danger">${svg("trash")} Remove for you</button>`,
      ].join("");
    }
    bw.appendChild(el); row.classList.add("pop-open"); pop = el;
    if (bw.getBoundingClientRect().top - $("msgs").getBoundingClientRect().top < 170) el.classList.add("down");
  }
  async function reactTo(m, type) {
    const prev = m.reactions.find((r) => r.user_id === user.id)?.type, next = prev === type ? null : type;
    m.reactions = m.reactions.filter((r) => r.user_id !== user.id);
    if (next) m.reactions.push({ user_id: user.id, type: next });
    renderMsgs(false);
    const { error } = next
      ? await sb.from("message_reactions").upsert({ message_id: m.id, user_id: user.id, type: next }, { onConflict: "message_id,user_id" })
      : await sb.from("message_reactions").delete().eq("message_id", m.id).eq("user_id", user.id);
    if (error) {
      m.reactions = m.reactions.filter((r) => r.user_id !== user.id); if (prev) m.reactions.push({ user_id: user.id, type: prev });
      renderMsgs(false); toast("Could not react: " + error.message, "error");
    }
  }
  function startReply(m) { ctx = { type: "reply", msg: m }; renderCtx(); $("msg-input").focus(); }
  function startEdit(m) { ctx = { type: "edit", msg: m }; renderCtx(); const i = $("msg-input"); i.value = m.content; i.dispatchEvent(new Event("input")); i.focus(); }
  async function unsend(m) {
    if (!confirm("Unsend this message for everyone?")) return;
    const { error } = await sb.from("messages").update({ deleted_at: new Date().toISOString(), content: "", media_path: null, media_type: null }).eq("id", m.id);
    if (error) return toast("Could not unsend: " + error.message, "error");
    if (m.media_path) sb.storage.from("message-attachments").remove([m.media_path]);
    Object.assign(m, { deleted_at: new Date().toISOString(), content: "", media_path: null, media_type: null, reactions: [] });
    if (ctx?.msg.id === m.id) { ctx = null; renderCtx(); }
    renderMsgs(false); loadConvs();
  }
  async function hideForMe(m) {
    const { error } = await sb.from("message_hidden").insert({ message_id: m.id, user_id: user.id });
    if (error) return toast("Could not remove: " + error.message, "error");
    msgs = msgs.filter((x) => x.id !== m.id);
    if (ctx?.msg.id === m.id) { ctx = null; renderCtx(); }
    renderMsgs(false); toast("Removed for you");
  }
  function renderCtx() {
    const bar = $("ctx-bar");
    if (!ctx) { bar.classList.add("hidden"); bar.innerHTML = ""; return; }
    bar.classList.remove("hidden");
    bar.innerHTML = `<div class="ctx-txt"><b>${ctx.type === "edit" ? "Edit message" : "Replying to " + esc(ctx.msg.sender_id === user.id ? "yourself" : nameOf(ctx.msg.sender_id))}</b><span>${esc(snippet(ctx.msg))}</span></div><button type="button" class="icon-btn sm" data-ctx-close aria-label="Cancel">${ic("close", 16)}</button>`;
  }
  function cancelCtx() { if (ctx?.type === "edit") { $("msg-input").value = ""; $("msg-input").style.height = "auto"; } ctx = null; renderCtx(); }

  $("msgs").addEventListener("click", (e) => {
    const rt = e.target.closest("[data-rxt]");
    const row = e.target.closest(".m"), m = row && msgs.find((x) => x.id === row.dataset.id);
    if (rt && m) { closePop(); return reactTo(m, rt.dataset.rxt); }
    const mi = e.target.closest("[data-mi]");
    if (mi && m) {
      closePop(); const k = mi.dataset.mi;
      if (k === "edit") startEdit(m); else if (k === "unsend") unsend(m); else if (k === "hide") hideForMe(m);
      else if (k === "copy") navigator.clipboard?.writeText(m.content).then(() => toast("Copied", "success"), () => toast("Could not copy", "error"));
      return;
    }
    const a = e.target.closest("[data-a]");
    if (a && m) {
      const k = a.dataset.a;
      if (k === "reply") { closePop(); return startReply(m); }
      return openPop(k === "react" ? "rxp" : "menu", row, m);
    }
    if (row && e.target.closest(".bub") && !e.target.closest("a,video,img")) {
      const was = row.classList.contains("sel");
      $("msgs").querySelectorAll(".m.sel").forEach((x) => x.classList.remove("sel"));
      if (!was) row.classList.add("sel");
    }
    const q = e.target.closest("[data-goto]");
    if (q && q.dataset.goto) {
      const t = $("msgs").querySelector(`.m[data-id="${q.dataset.goto}"]`);
      if (t) { t.scrollIntoView({ block: "center", behavior: "smooth" }); t.classList.add("flash"); setTimeout(() => t.classList.remove("flash"), 1500); }
      return;
    }
    if (e.target.closest(".pop")) return;
    closePop();
    const was = row?.classList.contains("sel");
    document.querySelectorAll("#msgs .m.sel").forEach((r) => r.classList.remove("sel"));
    if (row && e.target.closest(".bub") && !was && !e.target.closest("a,video")) row.classList.add("sel");
  });
  document.addEventListener("click", (e) => { if (pop && !e.target.closest("#msgs")) closePop(); });
  $("ctx-bar").addEventListener("click", (e) => { if (e.target.closest("[data-ctx-close]")) cancelCtx(); });

  /* ---------- Sending ---------- */
  function renderPending() {
    $("attach-prev").innerHTML = pending.map((f, i) => `<div class="prev">${f.type.startsWith("video") ? `<video src="${f.url}" muted playsinline></video>` : `<img src="${f.url}" alt="">`}<button type="button" data-rm="${i}" aria-label="Remove">${ic("close", 14)}</button></div>`).join("");
  }
  function addFiles(list) {
    [...list].forEach((f) => {
      const vid = f.type.startsWith("video"), max = vid ? 50 : 10;
      if (!vid && !f.type.startsWith("image")) return toast(`${f.name} is not an image or video`, "error");
      if (f.size > max * 1048576) return toast(`${f.name} is too large (max ${max} MB)`, "error");
      pending.push({ file: f, type: f.type, url: URL.createObjectURL(f) });
    });
    renderPending();
  }
  async function send() {
    const text = $("msg-input").value.trim();
    if (!active) return;
    const btn = $("send-btn");
    if (ctx?.type === "edit") {
      if (!text) return toast("A message can't be empty. Use Unsend to remove it.", "error");
      const m = ctx.msg; btn.disabled = true;
      if (text !== m.content) {
        const when = new Date().toISOString();
        const { error } = await sb.from("messages").update({ content: text, edited_at: when }).eq("id", m.id);
        if (error) { btn.disabled = false; return toast("Could not edit: " + error.message, "error"); }
        m.content = text; m.edited_at = when;
      }
      btn.disabled = false; cancelCtx(); renderMsgs(false); loadConvs(); return;
    }
    if (!text && !pending.length) return;
    const cid = active, replyId = ctx?.type === "reply" ? ctx.msg.id : null; btn.disabled = true;
    try {
      const rows = pending.length ? pending : [null];
      for (let i = 0; i < rows.length; i++) {
        const row = { conversation_id: cid, sender_id: user.id, content: i === 0 ? text : "", reply_to: i === 0 ? replyId : null };
        if (rows[i]) {
          const f = rows[i].file, ext = (f.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
          const path = `${cid}/${user.id}/${Date.now()}-${i}.${ext}`;
          const up = await sb.storage.from("message-attachments").upload(path, f, { contentType: f.type });
          if (up.error) throw up.error;
          row.media_path = path; row.media_type = f.type.startsWith("video") ? "video" : "image";
        }
        const { data, error } = await sb.from("messages").insert(row).select().single();
        if (error) throw error;
        if (active === cid) appendMsg({ ...data, message_reactions: [], message_hidden: [] });
      }
      pending.forEach((f) => URL.revokeObjectURL(f.url)); pending = []; renderPending();
      ctx = null; renderCtx();
      $("msg-input").value = ""; $("msg-input").style.height = "auto";
      const c = convById(cid);
      if (c && Date.now() - (notifiedAt.get(cid) || 0) > 300000) { // notify members at most once per 5 min per chat
        notifiedAt.set(cid, Date.now());
        const nrows = (c.is_group ? c.members : [c.other]).filter(Boolean).map((m) => ({ user_id: m.id, actor_id: user.id, type: "message" }));
        if (nrows.length) sb.from("notifications").insert(nrows).then(() => {});
      }
      loadConvs();
    } catch (err) { toast("Could not send: " + (err.message || err), "error"); }
    btn.disabled = false;
  }

  /* ---------- People search (new message / group / add members) ---------- */
  async function fetchPeople(q, exclude = []) {
    q = (q || "").replace(/[,()%*]/g, " ").trim();
    let req = sb.from("profiles").select("id,username,full_name,avatar_url").neq("id", user.id).order("full_name").limit(30);
    if (q) req = req.or(`full_name.ilike.%${q}%,username.ilike.%${q}%`);
    const { data } = await req;
    (data || []).forEach((p) => lastPeople.set(p.id, p));
    return (data || []).filter((p) => !exclude.includes(p.id));
  }
  const rowHTML = (p, sel, check) => `<button type="button" class="user-row ${sel ? "sel" : ""}" data-uid="${p.id}">${avatarHTML(p)}<div><b>${esc(p.full_name)}</b><small>@${esc(p.username)}</small></div>${check ? `<span class="chk">${sel ? ic("check", 14) : ""}</span>` : ""}</button>`;
  const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  // new 1-to-1 message
  const searchNew = async (q) => {
    const list = await fetchPeople(q);
    $("user-results").innerHTML = list.length ? list.map((p) => rowHTML(p, false, false)).join("") : '<div class="list-empty">No people found.</div>';
  };
  async function startChat(otherId) {
    const { data: cid, error } = await sb.rpc("get_or_create_conversation", { other_user: otherId });
    if (error) return toast("Could not start chat: " + error.message, "error");
    $("new-modal").classList.remove("open");
    await loadConvs(); openConv(cid);
  }

  // new group
  const gSel = new Map();
  function renderGSel() {
    $("g-chips").innerHTML = [...gSel.values()].map((p) => `<span class="chip">${esc(p.full_name)}<button type="button" data-rm="${p.id}" aria-label="Remove ${esc(p.full_name)}">${ic("close", 12)}</button></span>`).join("");
    const ok = $("g-name").value.trim().length > 0 && gSel.size >= 2;
    $("g-create").disabled = !ok;
    $("g-hint").textContent = gSel.size < 2 ? `Pick at least 2 people (${gSel.size} selected).` : `${gSel.size + 1} members including you.`;
  }
  const searchGroup = async (q) => {
    const list = await fetchPeople(q);
    $("g-results").innerHTML = list.length ? list.map((p) => rowHTML(p, gSel.has(p.id), true)).join("") : '<div class="list-empty">No people found.</div>';
  };
  function openGroupModal() { gSel.clear(); $("g-name").value = ""; $("g-search").value = ""; renderGSel(); searchGroup(""); $("group-modal").classList.add("open"); $("g-name").focus(); }
  async function createGroup() {
    const btn = $("g-create"); btn.disabled = true; btn.textContent = "Creating…";
    const { data: cid, error } = await sb.rpc("create_group_conversation", { group_name: $("g-name").value.trim(), member_ids: [...gSel.keys()] });
    btn.textContent = "Create group";
    if (error) { renderGSel(); return toast("Could not create group: " + error.message, "error"); }
    $("group-modal").classList.remove("open");
    await loadConvs(); openConv(cid); toast("Group created", "success");
  }

  // group info
  function renderInfo() {
    const c = convById(active); if (!c) return;
    $("i-name").value = c.name || "";
    const all = [{ ...profile, me: true }, ...c.members];
    $("i-members").innerHTML = all.map((p) => `<div class="user-row" style="cursor:default">${avatarHTML(p)}<div><b>${esc(p.full_name)}${p.me ? " (You)" : ""}</b><small>@${esc(p.username)}</small></div>${p.id === c.created_by ? '<span class="badge-admin">Creator</span>' : ""}</div>`).join("");
    $("i-add-toggle").innerHTML = `${ic("userplus", 18)} Add people`;
  }
  const searchAdd = async (q) => {
    const c = convById(active); if (!c) return;
    const list = await fetchPeople(q, [user.id, ...c.members.map((m) => m.id)]);
    $("i-results").innerHTML = list.length ? list.map((p) => rowHTML(p, false, false)).join("") : '<div class="list-empty">No one else to add.</div>';
  };
  async function leaveGroup() {
    const c = convById(active); if (!c || !confirm(`Leave "${cvName(c)}"? You will stop receiving its messages.`)) return;
    const { error } = await sb.from("conversation_participants").delete().eq("conversation_id", c.id).eq("user_id", user.id);
    if (error) return toast("Could not leave: " + error.message, "error");
    $("info-modal").classList.remove("open"); closeChat(); await loadConvs(); toast("You left the group");
  }

  /* ---------- Events ---------- */
  $("conv-list").addEventListener("click", (e) => { const b = e.target.closest(".conv"); if (b) openConv(b.dataset.id); });
  $("conv-search").addEventListener("input", renderConvs);
  $("back-btn").onclick = closeChat;
  $("send-form").addEventListener("submit", (e) => { e.preventDefault(); send(); });
  $("msg-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    if (e.key === "Escape" && ctx) cancelCtx();
  });
  $("msg-input").addEventListener("input", (e) => { e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px"; });
  $("att-img").onclick = () => $("file-img").click();
  $("att-vid").onclick = () => $("file-vid").click();
  [$("file-img"), $("file-vid")].forEach((i) => i.addEventListener("change", () => { addFiles(i.files); i.value = ""; }));
  $("attach-prev").addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (!b) return; URL.revokeObjectURL(pending[+b.dataset.rm].url); pending.splice(+b.dataset.rm, 1); renderPending(); });
  $("msgs").addEventListener("scroll", (e) => { const b = e.target; b.dataset.stick = b.scrollHeight - b.scrollTop - b.clientHeight < 140 ? "1" : "0"; });

  const modal = (id) => $(id);
  const shut = (id) => modal(id).classList.remove("open");
  ["new-modal", "group-modal", "info-modal"].forEach((id) => modal(id).addEventListener("click", (e) => { if (e.target.id === id) shut(id); }));
  $("new-chat").onclick = () => { $("user-search").value = ""; searchNew(""); modal("new-modal").classList.add("open"); $("user-search").focus(); };
  $("new-close").onclick = () => shut("new-modal");
  $("user-search").addEventListener("input", debounce((e) => searchNew(e.target.value.trim())));
  $("user-results").addEventListener("click", (e) => { const b = e.target.closest("[data-uid]"); if (b) startChat(b.dataset.uid); });

  $("new-group").onclick = openGroupModal;
  $("g-close").onclick = () => shut("group-modal");
  $("g-name").addEventListener("input", renderGSel);
  $("g-search").addEventListener("input", debounce((e) => searchGroup(e.target.value.trim())));
  $("g-results").addEventListener("click", (e) => {
    const b = e.target.closest("[data-uid]"); if (!b) return;
    const id = b.dataset.uid; if (gSel.has(id)) gSel.delete(id); else gSel.set(id, lastPeople.get(id));
    b.classList.toggle("sel", gSel.has(id)); b.querySelector(".chk").innerHTML = gSel.has(id) ? ic("check", 14) : ""; renderGSel();
  });
  $("g-chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rm]"); if (!b) return; gSel.delete(b.dataset.rm); renderGSel();
    const r = $("g-results").querySelector(`[data-uid="${b.dataset.rm}"]`); if (r) { r.classList.remove("sel"); r.querySelector(".chk").innerHTML = ""; }
  });
  $("g-create").onclick = createGroup;

  $("info-btn").onclick = () => { renderInfo(); $("i-add").classList.add("hidden"); modal("info-modal").classList.add("open"); };
  $("i-close").onclick = () => shut("info-modal");
  $("i-save").onclick = async () => {
    const name = $("i-name").value.trim(); if (!name) return toast("Please enter a group name", "error");
    const { error } = await sb.rpc("rename_group", { cid: active, new_name: name });
    if (error) return toast("Could not rename: " + error.message, "error");
    toast("Group renamed", "success"); await loadConvs(); renderInfo();
  };
  $("i-add-toggle").onclick = () => { $("i-add").classList.toggle("hidden"); if (!$("i-add").classList.contains("hidden")) { $("i-search").value = ""; searchAdd(""); $("i-search").focus(); } };
  $("i-search").addEventListener("input", debounce((e) => searchAdd(e.target.value.trim())));
  $("i-results").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-uid]"); if (!b) return;
    const { error } = await sb.rpc("add_group_members", { cid: active, member_ids: [b.dataset.uid] });
    if (error) return toast("Could not add: " + error.message, "error");
    toast("Member added", "success"); await loadConvs(); renderInfo(); searchAdd($("i-search").value.trim());
  });
  $("i-leave").onclick = leaveGroup;
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") ["new-modal", "group-modal", "info-modal"].forEach(shut); });

  /* ---------- Realtime ---------- */
  let reloadT;
  const reloadSoon = () => { clearTimeout(reloadT); reloadT = setTimeout(loadConvs, 250); };
  sb.channel("messenger-" + user.id)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, ({ new: m }) => {
      if (m.conversation_id === active) { appendMsg({ ...m, message_reactions: [], message_hidden: [] }); if (m.sender_id !== user.id) markRead(); }
      reloadSoon();
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, ({ new: m }) => {
      const x = msgs.find((y) => y.id === m.id);
      if (x) { Object.assign(x, { content: m.content, edited_at: m.edited_at, deleted_at: m.deleted_at, media_path: m.media_path, media_type: m.media_type, read_at: m.read_at }); if (m.deleted_at) x.reactions = []; renderMsgs(false); }
      reloadSoon();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions" }, (p) => {
      const r = p.eventType === "DELETE" ? p.old : p.new, x = r && msgs.find((y) => y.id === r.message_id); if (!x) return;
      x.reactions = x.reactions.filter((z) => z.user_id !== r.user_id);
      if (p.eventType !== "DELETE") x.reactions.push({ user_id: r.user_id, type: r.type });
      renderMsgs(false);
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversations" }, reloadSoon)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "conversation_participants", filter: `user_id=eq.${user.id}` }, reloadSoon)
    .subscribe();

  /* ---------- Start ---------- */
  await loadConvs();
  const params = new URLSearchParams(location.search);
  if (params.get("c") && convById(params.get("c"))) openConv(params.get("c"));
  else if (params.get("u")) {
    const { data } = await sb.from("profiles").select("id").eq("username", params.get("u").toLowerCase()).maybeSingle();
    if (data && data.id !== user.id) startChat(data.id); else toast("User not found", "error");
  }
  PPIS.hideLoader(1200);
})();