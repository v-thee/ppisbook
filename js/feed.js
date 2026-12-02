// Home page: tabs, feed, composer (real uploads to Supabase Storage), reactions, comments, share.
(async function () {
  const params = new URLSearchParams(location.search);
  const tab = params.get("tab") || "home";
  const { user, profile } = await PPIS.initProtected(tab);
  const { esc, ic, timeAgo, toast, avatarHTML } = PPIS;

  const EMOJI = { like: "👍", love: "❤️", care: "🤗", haha: "😆", wow: "😮", sad: "😢", angry: "😡" };
  const LABEL = { like: "Like", love: "Love", care: "Care", haha: "Haha", wow: "Wow", sad: "Sad", angry: "Angry" };
  let posts = [], query = params.get("q") || "";
  const byId = (id) => posts.find((p) => p.id === id);
  const firstName = profile.full_name.split(" ")[0];

  /* ---------- Sidebars ---------- */
  const LEFT = [["friends", "Friends"], ["groups", "Groups"], ["marketplace", "Marketplace", "market"], ["watch", "Watch"], ["memories", "Memories"], ["saved", "Saved"], ["pages", "Pages"], ["events", "Events"], ["gaming", "Gaming"]];
  document.getElementById("left-side").innerHTML =
    `<a class="side-item me" href="profile.html?u=${encodeURIComponent(profile.username)}">${avatarHTML(profile)}<span>${esc(profile.full_name)}</span></a>` +
    LEFT.map(([k, t, i]) => `<a class="side-item ${tab === k ? "active" : ""}" href="${k === "friends" ? "friends.html" : "index.html?tab=" + k}"><span class="side-ic">${ic(i || k, 22)}</span><span>${t}</span></a>`).join("") +
    `<a class="side-item" href="messages.html"><span class="side-ic">${ic("msg", 22)}</span><span>Messenger</span></a>`;

  async function loadContacts() {
    const { data } = await sb.from("profiles").select("id,username,full_name,avatar_url").neq("id", user.id).order("created_at", { ascending: false }).limit(10);
    const real = (data || []).map((p) => ({ ...p, href: `profile.html?u=${encodeURIComponent(p.username)}` }));
    const names = new Set(real.map((p) => p.full_name));
    const demo = Object.values(DEMO_USERS).filter((u) => !u.verified && !names.has(u.name)).map((u) => ({
      full_name: u.name, avatar_url: u.avatar_url,
      href: u.username ? `profile.html?u=${encodeURIComponent(u.username)}` : null,
    }));
    document.getElementById("right-side").innerHTML = `<h4 class="side-title">Contacts</h4>` +
      [...real, ...demo].slice(0, 12).map((c) => `<${c.href ? `a href="${c.href}"` : "div"} class="contact">${avatarHTML(c)}<span class="dot"></span><span>${esc(c.full_name)}</span></${c.href ? "a" : "div"}>`).join("");
  }

  /* ---------- Post model ---------- */
  function fromDemo(d, i) {
    const u = DEMO_USERS[d.user];
    const timeMatch = /^(\d+)(m|h|d)$/.exec(d.time);
    const ageMs = timeMatch ? Number(timeMatch[1]) * ({ m: 60000, h: 3600000, d: 86400000 }[timeMatch[2]]) : 0;
    return { id: "demo-" + i, demo: true, author: u, time: d.time, createdAt: Date.now() - ageMs, content: d.text,
      media: (d.photos || []).map((url) => ({ url, type: "image" })), shared: d.shared ? { author: d.shared.author, time: d.shared.time, content: d.shared.text, media: (d.shared.photos || []).map((url) => ({ url, type: "image" })) } : null,
      base: d.likes, tops: d.tops, mine: null, shares: d.shares, cextra: d.cextra || 0,
      tagged: (d.tagged || []).map((id) => DEMO_USERS[id]).filter(Boolean),
      comments: d.comments.map((c) => ({ author: c.author, content: c.text, time: c.time })), loaded: true, open: false };
  }
  function fromRow(r) {
    const rs = r.reactions || [], mine = rs.find((x) => x.user_id === user.id), others = rs.filter((x) => x.user_id !== user.id);
    const cnt = {}; others.forEach((x) => (cnt[x.type] = (cnt[x.type] || 0) + 1));
    return { id: r.id, demo: false, author: r.profiles || { full_name: "Unknown" }, time: timeAgo(r.created_at), createdAt: new Date(r.created_at).getTime(), content: r.content,
      media: (r.post_media || []).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((m) => ({ url: m.url, type: m.media_type })),
      shared: null, base: others.length, tops: Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]), mine: mine ? mine.type : null, shares: 0, cextra: 0,
      commentCount: r.comments?.[0]?.count || 0, comments: [], loaded: false, open: false };
  }

  async function loadReal() {
    const { data, error } = await sb.from("posts")
      .select("id,user_id,content,created_at,profiles(id,username,full_name,avatar_url),post_media(id,url,media_type,created_at),reactions(user_id,type),comments(count)")
      .order("created_at", { ascending: false }).limit(50);
    if (error) { toast("Could not load posts: " + error.message, "error"); return []; }
    return data.map(fromRow);
  }
  async function refresh() {
    const old = new Map(posts.map((p) => [p.id, p]));
    const real = (await loadReal()).map((p) => { const o = old.get(p.id); if (o) { p.open = o.open; p.comments = o.comments; p.loaded = o.loaded; } return p; });
    const demo = posts.filter((p) => p.demo);
    const demoPosts = demo.length ? demo : DEMO_POSTS.map(fromDemo);
    posts = [...real, ...demoPosts].sort((a, b) => b.createdAt - a.createdAt);
    renderFeed();
  }

  /* ---------- Rendering ---------- */
  const verified = (a) => (a?.verified ? `<span class="vf" title="Verified">${ic("check", 12)}</span>` : "");
  function mediaHTML(media) {
    if (!media.length) return "";
    const show = media.slice(0, 4), extra = media.length - 4;
    return `<div class="m-grid n${show.length}">${show.map((m, i) => {
      const inner = m.type === "video"
        ? `<video src="${esc(m.url)}" controls preload="metadata" playsinline></video>`
        : `<img src="${esc(m.url)}" alt="" loading="lazy" onerror="this.parentElement.classList.add('missing')">`;
      return `<div class="m-item">${inner}${i === 3 && extra > 0 ? `<div class="m-more">+${extra}</div>` : ""}</div>`;
    }).join("")}</div>`;
  }
  function commentsHTML(p) {
    const list = p.loaded ? p.comments.map((c) => `<div class="comment">${avatarHTML(c.author, "avatar-sm")}<div><div class="bubble"><b>${esc(c.author?.full_name || c.author?.name)}</b><span>${esc(c.content)}</span></div><small>${c.time || ""}</small></div></div>`).join("") : '<p class="muted">Loading comments…</p>';
    return `<div class="comments">${list}
      <form class="comment-form" data-id="${p.id}">${avatarHTML(profile, "avatar-sm")}<input name="text" placeholder="Write a comment…" autocomplete="off" maxlength="500"><button class="send" aria-label="Send comment">${ic("send", 18)}</button></form></div>`;
  }
  function postHTML(p) {
    const total = p.base + (p.mine ? 1 : 0);
    const tops = [...new Set([...p.tops, ...(p.mine ? [p.mine] : [])])].slice(0, 3);
    const cc = (p.loaded ? p.comments.length : p.commentCount) + p.cextra;
    const own = !p.demo && p.author.id === user.id;
    const name = p.author.full_name || p.author.name;
    const authorName = p.author.username
      ? `<a href="profile.html?u=${encodeURIComponent(p.author.username)}">${esc(name)}</a>`
      : esc(name);
    const tagged = p.tagged?.length
      ? `<span class="byline-with">is with</span>${p.tagged.map((person) => {
        const taggedName = person.username
          ? `<a href="profile.html?u=${encodeURIComponent(person.username)}">${esc(person.full_name || person.name)}</a>`
          : esc(person.full_name || person.name);
        return `<strong>${taggedName}</strong>`;
      }).join("")}`
      : "";
    const sh = p.shared;
    return `<article class="card post" data-id="${p.id}">
      <header class="post-head">${avatarHTML(p.author)}
        <div class="post-who"><div class="post-byline"><strong>${authorName}${verified(p.author)}</strong>${tagged}</div><span class="post-meta">${esc(p.time)} · ${ic("globe", 12)}</span></div>
        ${own ? `<button class="icon-btn sm" data-act="delete" title="Delete post" aria-label="Delete post">${ic("trash", 18)}</button>` : ""}
      </header>
      ${p.content ? `<div class="post-text ${!p.media.length && !sh && p.content.length < 90 ? "big" : ""}">${esc(p.content)}</div>` : ""}
      ${sh ? `<div class="shared"><div class="post-head">${avatarHTML(sh.author)}<div class="post-who"><div class="post-byline"><strong>${esc(sh.author.name)}${verified(sh.author)}</strong></div><span class="post-meta">${esc(sh.time)} · ${ic("globe", 12)}</span></div></div><div class="post-text">${esc(sh.content)}</div>${mediaHTML(sh.media)}</div>` : ""}
      ${mediaHTML(p.media)}
      <div class="stats"><span class="rx">${tops.map((t) => `<i>${RX.icon(t, 22)}</i>`).join("")}${total ? `<em>${total.toLocaleString()}</em>` : ""}</span>
        <span>${cc ? `<button class="link" data-act="comment">${cc} comment${cc === 1 ? "" : "s"}</button>` : ""}${p.shares ? ` · ${p.shares} share${p.shares === 1 ? "" : "s"}` : ""}</span></div>
      <div class="actions">
        <div class="act-wrap"><button class="act ${p.mine ? "on r-" + p.mine : ""}" data-act="like">${p.mine ? `<span class="em">${RX.icon(p.mine, 22)}</span> ${LABEL[p.mine]}` : `${ic("like", 20)} Like`}</button>
          <div class="react-pop">${Object.keys(EMOJI).map((t) => `<button data-act="react" data-type="${t}" data-label="${LABEL[t]}" aria-label="${LABEL[t]}">${RX.icon(t, 40)}</button>`).join("")}</div></div>
        <button class="act ${p.open ? "on" : ""}" data-act="comment">${ic("comment", 20)} Comment</button>
        <button class="act" data-act="share">${ic("share", 20)} Share</button>
      </div>
      ${p.open ? commentsHTML(p) : ""}
    </article>`;
  }
  const hasVideo = (p) => p.media.some((m) => m.type === "video");
  const COMING = { friends: "Friends", groups: "Groups", marketplace: "Marketplace", gaming: "Gaming", memories: "Memories", saved: "Saved", pages: "Pages", events: "Events" };

  function renderFeed() {
    const list = document.getElementById("feed-list"); if (!list) return;
    let items = posts;
    if (tab === "watch") items = items.filter(hasVideo);
    const q = query.trim().toLowerCase();
    if (q) items = items.filter((p) => (p.content || "").toLowerCase().includes(q) || (p.author.full_name || p.author.name || "").toLowerCase().includes(q));
    list.innerHTML = items.length ? items.map(postHTML).join("") :
      `<div class="card empty">${ic(tab === "watch" ? "watch" : "search", 40)}<h3>${tab === "watch" ? "No videos yet" : "No results"}</h3><p>${tab === "watch" ? "Upload a video with Create and it will show up here." : "Try a different search."}</p></div>`;
  }
  const rerender = (id) => { const el = document.querySelector(`.post[data-id="${id}"]`), p = byId(id); if (el && p) el.outerHTML = postHTML(p); };

  /* ---------- Actions ---------- */
  const notify = (to, type, post_id) => sb.from("notifications").insert({ user_id: to, actor_id: user.id, type, post_id }).then(() => {});

  async function setReaction(p, type) {
    const prev = p.mine, next = prev === type ? null : type;
    p.mine = next; rerender(p.id);
    if (p.demo) return;
    const { error } = next
      ? await sb.from("reactions").upsert({ post_id: p.id, user_id: user.id, type: next }, { onConflict: "post_id,user_id" })
      : await sb.from("reactions").delete().eq("post_id", p.id).eq("user_id", user.id);
    if (error) { p.mine = prev; rerender(p.id); return toast("Could not save reaction", "error"); }
    if (next && !prev && p.author.id !== user.id) notify(p.author.id, "reaction", p.id);
  }
  async function loadComments(p) {
    const { data, error } = await sb.from("comments").select("id,content,created_at,user_id,profiles(id,full_name,username,avatar_url)").eq("post_id", p.id).order("created_at");
    if (error) { toast("Could not load comments", "error"); p.loaded = true; }
    else { p.comments = data.map((c) => ({ id: c.id, author: c.profiles, content: c.content, time: timeAgo(c.created_at) })); p.loaded = true; }
    rerender(p.id);
  }
  async function addComment(p, text) {
    if (p.demo) { p.comments.push({ author: profile, content: text, time: "Just now" }); return rerender(p.id); }
    const { error } = await sb.from("comments").insert({ post_id: p.id, user_id: user.id, content: text });
    if (error) return toast("Could not post comment: " + error.message, "error");
    p.comments.push({ author: profile, content: text, time: "Just now" }); rerender(p.id);
    if (p.author.id !== user.id) notify(p.author.id, "comment", p.id);
  }
  async function deletePost(p) {
    if (!confirm("Delete this post? This cannot be undone.")) return;
    const paths = p.media.map((m) => decodeURIComponent((m.url.split("/post-media/")[1] || "").split("?")[0])).filter(Boolean);
    const { error } = await sb.from("posts").delete().eq("id", p.id);
    if (error) return toast("Could not delete: " + error.message, "error");
    if (paths.length) sb.storage.from("post-media").remove(paths);
    posts = posts.filter((x) => x.id !== p.id); renderFeed(); toast("Post deleted", "success");
  }
  async function share(p) {
    const url = location.origin + location.pathname + (p.demo ? "" : "?post=" + p.id);
    try { await navigator.clipboard.writeText(url); toast("Link copied to clipboard", "success"); } catch { toast("Share link: " + url); }
    if (p.demo) { p.shares++; rerender(p.id); }
  }

  /* ---------- Feed column ---------- */
  const col = document.getElementById("feed-col");
  if (COMING[tab]) {
    col.innerHTML = `<div class="feed"><div class="card empty">${ic(tab === "marketplace" ? "market" : tab, 44)}<h3>${COMING[tab]}</h3><p>This section isn't available in this version of PPISBOOK yet.</p><a class="btn btn-primary" href="index.html">Back to Home</a></div></div>`;
  } else {
    col.innerHTML = `<div class="feed">
      ${tab === "home" ? `<div class="card composer">
        <div class="composer-row">${avatarHTML(profile)}<button class="composer-input" id="open-composer">What's on your mind, ${esc(firstName)}?</button></div>
        <div class="composer-tools"><button class="tool" data-pick="video"><span class="t-video">${ic("video", 22)}</span> Video</button><button class="tool" data-pick="image"><span class="t-photo">${ic("photo", 22)}</span> Photo</button></div></div>` : `<div class="card tab-title"><h2>${ic("watch", 26)} Watch</h2></div>`}
      <div id="feed-list"></div></div>`;
    posts = DEMO_POSTS.map(fromDemo).sort((a, b) => b.createdAt - a.createdAt); renderFeed();
    const comp = col.querySelector(".composer");
    if (comp && typeof Stories !== "undefined") { const s = document.createElement("div"); s.id = "stories"; comp.after(s); Stories.init({ user, profile, el: s }); }
    const people = document.createElement("div"); people.id = "people"; document.getElementById("feed-list").before(people);
    let pt;
    const showPeople = (val) => { clearTimeout(pt); pt = setTimeout(async () => {
      const q = (val || "").replace(/[,()%*]/g, " ").trim();
      if (q.length < 2) { people.innerHTML = ""; return; }
      const { data } = await sb.from("profiles").select("id,username,full_name,avatar_url").neq("id", user.id).or(`full_name.ilike.%${q}%,username.ilike.%${q}%`).limit(6);
      people.innerHTML = data && data.length ? `<div class="card"><h4 class="side-title" style="margin:0 0 6px">People</h4>${data.map((p) => `<a class="contact" href="profile.html?u=${encodeURIComponent(p.username)}">${avatarHTML(p)}<span>${esc(p.full_name)} <small class="muted">@${esc(p.username)}</small></span></a>`).join("")}</div>` : "";
    }, 250); };
    showPeople(query);
    const list = document.getElementById("feed-list");

    list.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      const art = b.closest(".post"), p = byId(art.dataset.id); if (!p) return;
      const act = b.dataset.act;
      if (act === "like") { if (b.dataset.lp) { delete b.dataset.lp; return; } setReaction(p, p.mine || "like"); }
      else if (act === "react") setReaction(p, b.dataset.type);
      else if (act === "comment") { p.open = !p.open || e.target.closest(".link") ? true : false; rerender(p.id); if (p.open && !p.loaded) loadComments(p); else if (p.open) document.querySelector(`.post[data-id="${p.id}"] .comment-form input`)?.focus(); }
      else if (act === "share") share(p);
      else if (act === "delete") deletePost(p);
    });
    list.addEventListener("submit", (e) => {
      const f = e.target.closest(".comment-form"); if (!f) return; e.preventDefault();
      const text = f.text.value.trim(), p = byId(f.dataset.id); if (!text || !p) return;
      f.text.value = ""; addComment(p, text);
    });
    // touch: long-press Like shows the reaction picker
    let lp;
    list.addEventListener("touchstart", (e) => { const b = e.target.closest('[data-act="like"]'); if (!b) return; lp = setTimeout(() => { b.parentElement.classList.add("show"); b.dataset.lp = "1"; }, 420); }, { passive: true });
    list.addEventListener("touchend", () => clearTimeout(lp));
    document.addEventListener("touchstart", (e) => { if (!e.target.closest(".act-wrap")) document.querySelectorAll(".act-wrap.show").forEach((w) => w.classList.remove("show")); }, { passive: true });
    list.addEventListener("click", (e) => { if (e.target.closest(".react-pop")) setTimeout(() => document.querySelectorAll(".act-wrap.show").forEach((w) => w.classList.remove("show")), 50); });
    document.getElementById("search-input").addEventListener("input", (e) => { query = e.target.value; renderFeed(); showPeople(query); });
    refresh();
    sb.channel("feed").on("postgres_changes", { event: "*", schema: "public", table: "posts" }, () => refresh()).subscribe();
  }

  /* ---------- Composer modal ---------- */
  let files = [];
  const modal = document.createElement("div");
  modal.className = "modal"; modal.id = "composer-modal";
  modal.innerHTML = `<div class="modal-box card" role="dialog" aria-label="Create post">
    <div class="modal-head"><h3>Create post</h3><button class="icon-btn sm" id="cm-close" aria-label="Close">${ic("close", 18)}</button></div>
    <div class="post-head">${avatarHTML(profile)}<div class="post-who"><b>${esc(profile.full_name)}</b><span>${ic("globe", 12)} Public</span></div></div>
    <textarea id="cm-text" placeholder="What's on your mind, ${esc(firstName)}?" maxlength="3000"></textarea>
    <div id="cm-prev" class="cm-prev"></div>
    <div class="cm-add"><span>Add to your post</span><div><button class="tool-ic" id="cm-img" title="Photo" aria-label="Add photo"><span class="t-photo">${ic("photo", 24)}</span></button><button class="tool-ic" id="cm-vid" title="Video" aria-label="Add video"><span class="t-video">${ic("video", 24)}</span></button></div></div>
    <input type="file" id="cm-file-img" accept="image/*" multiple hidden><input type="file" id="cm-file-vid" accept="video/*" multiple hidden>
    <button class="btn btn-primary" id="cm-post" disabled style="width:100%;padding:12px">Post</button></div>`;
  document.body.appendChild(modal);
  const $ = (id) => document.getElementById(id);

  function updateComposer() {
    $("cm-post").disabled = !($("cm-text").value.trim() || files.length);
    $("cm-prev").innerHTML = files.map((f, i) => `<div class="prev">${f.type.startsWith("video") ? `<video src="${f.url}" muted playsinline></video>` : `<img src="${f.url}" alt="">`}<button data-rm="${i}" aria-label="Remove">${ic("close", 14)}</button></div>`).join("");
  }
  function addFiles(list) {
    [...list].forEach((f) => {
      const vid = f.type.startsWith("video"), max = vid ? 50 : 10;
      if (!f.type.startsWith("image") && !vid) return toast(`${f.name} is not an image or video`, "error");
      if (f.size > max * 1048576) return toast(`${f.name} is too large (max ${max} MB)`, "error");
      files.push({ file: f, type: f.type, url: URL.createObjectURL(f) });
    });
    updateComposer();
  }
  function openComposer(pick) { modal.classList.add("open"); $("cm-text").focus(); if (pick === "image") $("cm-file-img").click(); if (pick === "video") $("cm-file-vid").click(); }
  function closeComposer() { modal.classList.remove("open"); }

  $("cm-close").onclick = closeComposer;
  modal.addEventListener("click", (e) => { if (e.target === modal) closeComposer(); });
  $("cm-text").addEventListener("input", updateComposer);
  $("cm-img").onclick = () => $("cm-file-img").click();
  $("cm-vid").onclick = () => $("cm-file-vid").click();
  [$("cm-file-img"), $("cm-file-vid")].forEach((inp) => inp.addEventListener("change", () => { addFiles(inp.files); inp.value = ""; }));
  $("cm-prev").addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (!b) return; URL.revokeObjectURL(files[+b.dataset.rm].url); files.splice(+b.dataset.rm, 1); updateComposer(); });
  $("cm-post").onclick = async () => {
    const btn = $("cm-post"), content = $("cm-text").value.trim();
    btn.disabled = true; btn.textContent = "Posting…";
    const { data: post, error } = await sb.from("posts").insert({ user_id: user.id, content }).select("id").single();
    if (error) { btn.textContent = "Post"; updateComposer(); return toast("Could not create post: " + error.message, "error"); }
    try {
      for (let i = 0; i < files.length; i++) {
        btn.textContent = `Uploading ${i + 1}/${files.length}…`;
        const f = files[i].file, ext = (f.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
        const path = `${user.id}/${post.id}/${Date.now()}-${i}.${ext}`;
        const up = await sb.storage.from("post-media").upload(path, f, { contentType: f.type, cacheControl: "3600" });
        if (up.error) throw up.error;
        const { data: pub } = sb.storage.from("post-media").getPublicUrl(path);
        const ins = await sb.from("post_media").insert({ post_id: post.id, user_id: user.id, url: pub.publicUrl, media_type: f.type.startsWith("video") ? "video" : "image" });
        if (ins.error) throw ins.error;
      }
    } catch (err) {
      await sb.from("posts").delete().eq("id", post.id);
      btn.textContent = "Post"; updateComposer();
      return toast("Upload failed: " + err.message, "error");
    }
    files.forEach((f) => URL.revokeObjectURL(f.url)); files = [];
    $("cm-text").value = ""; btn.textContent = "Post"; updateComposer(); closeComposer();
    toast("Posted!", "success");
    if (tab !== "home" && tab !== "watch") location.href = "index.html"; else refresh();
  };

  document.addEventListener("click", (e) => {
    if (e.target.closest("#open-composer")) openComposer();
    const t = e.target.closest("[data-pick]"); if (t) openComposer(t.dataset.pick);
    const c = e.target.closest("#create-btn"); if (c) { e.preventDefault(); openComposer(); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeComposer(); });
  if (params.get("compose")) openComposer();

  loadContacts();
  PPIS.hideLoader();
})();