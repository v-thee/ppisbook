// Messenger: inbox, 1-to-1 chat, attachments (private bucket + signed URLs), realtime, seen status.
(async function () {
  const { user, profile } = await PPIS.initProtected("messages");
  const { esc, ic, toast, avatarHTML, timeAgo } = PPIS;
  const $ = (id) => document.getElementById(id);
  const BACK = '<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  const COMPOSE = '<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';

  // static icons
  $("new-chat").innerHTML = COMPOSE; $("back-btn").innerHTML = BACK; $("new-close").innerHTML = ic("close", 18);
  $("att-img").innerHTML = `<span class="t-photo">${ic("photo", 24)}</span>`;
  $("att-vid").innerHTML = `<span class="t-video">${ic("video", 24)}</span>`;
  $("send-btn").innerHTML = ic("send", 18);
  $("chat-empty").innerHTML = `${ic("msg", 54)}<h3>Your messages</h3><p>Select a chat, or start a new one with the compose button.</p>`;

  let convs = [], active = null, msgs = [], pending = [];
  const urlCache = new Map(), notifiedAt = new Map();
  const convById = (id) => convs.find((c) => c.id === id);

  const hhmm = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const dayLabel = (iso) => {
    const d = new Date(iso), t = new Date(), y = new Date(Date.now() - 864e5);
    if (d.toDateString() === t.toDateString()) return "Today";
    if (d.toDateString() === y.toDateString()) return "Yesterday";
    return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  };
  const preview = (m) => !m ? "Say hi 👋" : (m.sender_id === user.id ? "You: " : "") + (m.content || (m.media_type === "video" ? "Sent a video" : "Sent a photo"));

  /* ---------- Conversation list ---------- */
  async function loadConvs() {
    const { data: mine, error } = await sb.from("conversation_participants").select("conversation_id,last_read_at,conversations(updated_at)").eq("user_id", user.id);
    if (error) { toast("Could not load chats: " + error.message, "error"); return; }
    const ids = mine.map((m) => m.conversation_id);
    if (!ids.length) { convs = []; renderConvs(); return; }
    const [{ data: parts }, { data: ms }] = await Promise.all([
      sb.from("conversation_participants").select("conversation_id,profiles(id,username,full_name,avatar_url)").in("conversation_id", ids).neq("user_id", user.id),
      sb.from("messages").select("id,conversation_id,sender_id,content,media_type,created_at,read_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(400),
    ]);
    convs = mine.map((m) => {
      const cm = (ms || []).filter((x) => x.conversation_id === m.conversation_id);
      return { id: m.conversation_id, other: (parts || []).find((p) => p.conversation_id === m.conversation_id)?.profiles, last: cm[0] || null,
        unread: m.conversation_id === active ? 0 : cm.filter((x) => x.sender_id !== user.id && !x.read_at).length,
        updated: cm[0]?.created_at || m.conversations?.updated_at || "" };
    }).filter((c) => c.other).sort((a, b) => b.updated.localeCompare(a.updated));
    renderConvs();
  }
  function renderConvs() {
    const q = $("conv-search").value.trim().toLowerCase();
    const items = convs.filter((c) => !q || c.other.full_name.toLowerCase().includes(q) || c.other.username.includes(q));
    $("conv-list").innerHTML = items.length ? items.map((c) => `
      <button class="conv ${c.id === active ? "on" : ""} ${c.unread ? "unread" : ""}" data-id="${c.id}">
        ${avatarHTML(c.other, "avatar-lg")}
        <div class="meta"><b>${esc(c.other.full_name)}</b><span class="prev">${esc(preview(c.last))}</span></div>
        <div class="side"><span>${c.last ? timeAgo(c.last.created_at) : ""}</span>${c.unread ? `<span class="ub">${c.unread}</span>` : ""}</div>
      </button>`).join("")
      : `<div class="list-empty">${q ? "No chats match your search." : "No chats yet. Tap the compose button to message someone."}</div>`;
  }

  /* ---------- Messages ---------- */
  async function signed(path) {
    if (urlCache.has(path)) return urlCache.get(path);
    const { data, error } = await sb.storage.from("message-attachments").createSignedUrl(path, 3600);
    if (error) return null;
    urlCache.set(path, data.signedUrl); return data.signedUrl;
  }
  async function hydrateMedia() {
    for (const el of document.querySelectorAll("#msgs .m-media[data-path]")) {
      const url = await signed(el.dataset.path); const type = el.dataset.type;
      if (!el.isConnected) continue;
      el.removeAttribute("data-path");
      el.innerHTML = !url ? '<div class="fail">Attachment unavailable</div>'
        : type === "video" ? `<video src="${esc(url)}" controls preload="metadata" playsinline></video>`
        : `<a href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" alt="Photo"></a>`;
      const box = $("msgs"); if (box.dataset.stick === "1") box.scrollTop = box.scrollHeight;
    }
  }
  function renderMsgs(forceBottom) {
    const box = $("msgs");
    const near = forceBottom || box.scrollHeight - box.scrollTop - box.clientHeight < 140;
    const lastMine = [...msgs].reverse().find((m) => m.sender_id === user.id);
    const other = convById(active)?.other;
    let html = "", lastDay = "";
    msgs.forEach((m, i) => {
      const mine = m.sender_id === user.id, d = dayLabel(m.created_at);
      if (d !== lastDay) { html += `<div class="day">${d}</div>`; lastDay = d; }
      const next = msgs[i + 1], endOfGroup = !next || next.sender_id !== m.sender_id;
      const body = m.media_path ? `<div class="m-media" data-path="${esc(m.media_path)}" data-type="${m.media_type}"><div class="ph"></div></div>` : "";
      const text = m.content ? `<div class="${m.media_path ? "cap" : ""}">${esc(m.content)}</div>` : "";
      html += `<div class="m ${mine ? "me" : "them"}" data-id="${m.id}">${mine ? "" : endOfGroup ? avatarHTML(other, "avatar-xs") : '<span class="sp"></span>'}
        <div class="bub ${m.media_path ? "media" : ""}">${body}${text}<time>${hhmm(m.created_at)}</time></div></div>`;
      if (lastMine && m.id === lastMine.id) html += `<div class="status">${m.read_at ? "Seen" : "Sent"}</div>`;
    });
    box.innerHTML = html || `<div class="list-empty">Say hi to ${esc(other?.full_name || "them")} 👋</div>`;
    box.dataset.stick = near ? "1" : "0";
    if (near) box.scrollTop = box.scrollHeight;
    hydrateMedia();
  }
  function appendMsg(m) {
    if (msgs.some((x) => x.id === m.id)) return;
    msgs.push(m); renderMsgs(m.sender_id === user.id);
  }
  async function markRead() {
    if (!active) return;
    const now = new Date().toISOString();
    await sb.from("messages").update({ read_at: now }).eq("conversation_id", active).neq("sender_id", user.id).is("read_at", null);
    await sb.from("conversation_participants").update({ last_read_at: now }).eq("conversation_id", active).eq("user_id", user.id);
    const c = convById(active); if (c) { c.unread = 0; renderConvs(); }
    PPIS.refreshMsgBadge?.();
  }

  async function openConv(id) {
    const c = convById(id); if (!c) return;
    active = id; msgs = []; pending = []; renderPending();
    $("msgr").classList.add("chat-open"); $("chat-empty").classList.add("hidden"); $("chat").classList.remove("hidden");
    $("chat-who").innerHTML = `${avatarHTML(c.other)}<div><b>${esc(c.other.full_name)}</b><small>@${esc(c.other.username)}</small></div>`;
    $("msgs").innerHTML = '<div class="list-empty">Loading…</div>';
    history.replaceState(null, "", "messages.html?c=" + id);
    renderConvs();
    const { data, error } = await sb.from("messages").select("*").eq("conversation_id", id).order("created_at", { ascending: true }).limit(300);
    if (active !== id) return;
    if (error) { toast("Could not load messages: " + error.message, "error"); return; }
    msgs = data; renderMsgs(true); markRead();
    if (window.matchMedia("(min-width: 801px)").matches) $("msg-input").focus();
  }
  function closeChat() {
    active = null; $("msgr").classList.remove("chat-open"); $("chat").classList.add("hidden"); $("chat-empty").classList.remove("hidden");
    history.replaceState(null, "", "messages.html"); renderConvs();
  }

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
    if (!active || (!text && !pending.length)) return;
    const cid = active, btn = $("send-btn"); btn.disabled = true;
    try {
      if (pending.length) {
        for (let i = 0; i < pending.length; i++) {
          const f = pending[i].file, ext = (f.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
          const path = `${cid}/${user.id}/${Date.now()}-${i}.${ext}`;
          const up = await sb.storage.from("message-attachments").upload(path, f, { contentType: f.type });
          if (up.error) throw up.error;
          const { data, error } = await sb.from("messages").insert({ conversation_id: cid, sender_id: user.id, content: i === 0 ? text : "", media_path: path, media_type: f.type.startsWith("video") ? "video" : "image" }).select().single();
          if (error) throw error;
          if (active === cid) appendMsg(data);
        }
      } else {
        const { data, error } = await sb.from("messages").insert({ conversation_id: cid, sender_id: user.id, content: text }).select().single();
        if (error) throw error;
        if (active === cid) appendMsg(data);
      }
      pending.forEach((f) => URL.revokeObjectURL(f.url)); pending = []; renderPending();
      $("msg-input").value = ""; $("msg-input").style.height = "auto";
      // notify the other person at most once every 5 minutes per chat
      const c = convById(cid);
      if (c && Date.now() - (notifiedAt.get(cid) || 0) > 300000) {
        notifiedAt.set(cid, Date.now());
        sb.from("notifications").insert({ user_id: c.other.id, actor_id: user.id, type: "message" }).then(() => {});
      }
      loadConvs();
    } catch (err) { toast("Could not send: " + (err.message || err), "error"); }
    btn.disabled = false;
  }

  /* ---------- New chat ---------- */
  async function searchUsers(q) {
    q = q.replace(/[,()%*]/g, " ").trim();
    let req = sb.from("profiles").select("id,username,full_name,avatar_url").neq("id", user.id).order("full_name").limit(15);
    if (q) req = req.or(`full_name.ilike.%${q}%,username.ilike.%${q}%`);
    const { data, error } = await req;
    if (error) { $("user-results").innerHTML = '<div class="list-empty">Search failed.</div>'; return; }
    $("user-results").innerHTML = data.length ? data.map((p) => `<button class="user-row" data-uid="${p.id}">${avatarHTML(p)}<div><b>${esc(p.full_name)}</b><small>@${esc(p.username)}</small></div></button>`).join("") : '<div class="list-empty">No people found.</div>';
  }
  async function startChat(otherId) {
    const { data: cid, error } = await sb.rpc("get_or_create_conversation", { other_user: otherId });
    if (error) return toast("Could not start chat: " + error.message, "error");
    $("new-modal").classList.remove("open");
    await loadConvs(); openConv(cid);
  }

  /* ---------- Events ---------- */
  $("conv-list").addEventListener("click", (e) => { const b = e.target.closest(".conv"); if (b) openConv(b.dataset.id); });
  $("conv-search").addEventListener("input", renderConvs);
  $("back-btn").onclick = closeChat;
  $("send-form").addEventListener("submit", (e) => { e.preventDefault(); send(); });
  $("msg-input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
  $("msg-input").addEventListener("input", (e) => { e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px"; });
  $("att-img").onclick = () => $("file-img").click();
  $("att-vid").onclick = () => $("file-vid").click();
  [$("file-img"), $("file-vid")].forEach((i) => i.addEventListener("change", () => { addFiles(i.files); i.value = ""; }));
  $("attach-prev").addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (!b) return; URL.revokeObjectURL(pending[+b.dataset.rm].url); pending.splice(+b.dataset.rm, 1); renderPending(); });
  $("msgs").addEventListener("scroll", (e) => { const b = e.target; b.dataset.stick = b.scrollHeight - b.scrollTop - b.clientHeight < 140 ? "1" : "0"; });
  $("new-chat").onclick = () => { $("new-modal").classList.add("open"); $("user-search").value = ""; searchUsers(""); $("user-search").focus(); };
  $("new-close").onclick = () => $("new-modal").classList.remove("open");
  $("new-modal").addEventListener("click", (e) => { if (e.target.id === "new-modal") $("new-modal").classList.remove("open"); });
  let t; $("user-search").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => searchUsers(e.target.value), 250); });
  $("user-results").addEventListener("click", (e) => { const b = e.target.closest("[data-uid]"); if (b) startChat(b.dataset.uid); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("new-modal").classList.remove("open"); });

  /* ---------- Realtime ---------- */
  let reloadT;
  const reloadSoon = () => { clearTimeout(reloadT); reloadT = setTimeout(loadConvs, 250); };
  sb.channel("messenger-" + user.id)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, ({ new: m }) => {
      if (m.conversation_id === active) { appendMsg(m); if (m.sender_id !== user.id) markRead(); }
      reloadSoon();
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, ({ new: m }) => {
      const x = msgs.find((y) => y.id === m.id);
      if (x && m.conversation_id === active) { x.read_at = m.read_at; renderMsgs(false); }
    })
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