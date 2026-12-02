// Stories: upload image stories, story bar on the feed, full-screen viewer with 24h expiry.
// Includes a few built-in demo stories (from demo-data.js) so the bar looks alive.
const Stories = (() => {
  const { esc, ic, toast, avatarHTML, timeAgo } = PPIS;
  let user, profile, el, groups = [], cur = null, timer = null, pick = null;

  const expiresIn = (iso) => { const h = Math.max(1, Math.ceil((new Date(iso) - Date.now()) / 36e5)); return `Expires in ${h}h`; };

  function demoGroups() {
    if (typeof DEMO_USERS === "undefined") return [];
    const mk = (key, hrs, caption, img) => { const u = DEMO_USERS[key], now = Date.now();
      return { user: u, own: false, demo: true, items: [{ demo: true, media_url: img || u.avatar_url, caption, created_at: new Date(now - hrs * 36e5).toISOString(), expires_at: new Date(now + (24 - hrs) * 36e5).toISOString() }] }; };
    return [
      mk("mady", 2, "Study date ☕📚", "assets/images/mady-story.jpg"),
      mk("nadine", 4, "Golden hour 🌅", "assets/images/nadine-story.jpg"),
      mk("minghao", 5, "Fresh from the shoot 📸", "assets/images/minghao-story.jpg"),
      mk("regina", 7, "Outfit check 💅", "assets/images/regina-story.jpg"),
      mk("council", 9, "Foundation Week starts Friday! 💜", "assets/images/ssc-stort.jpg"),
    ];
  }

  async function load() {
    const { data, error } = await sb.from("stories").select("id,user_id,media_url,caption,created_at,expires_at,profiles(id,username,full_name,avatar_url)")
      .gt("expires_at", new Date().toISOString()).order("created_at", { ascending: true });
    const byUser = new Map();
    (error ? [] : data).forEach((s) => { if (!byUser.has(s.user_id)) byUser.set(s.user_id, { user: s.profiles, own: s.user_id === user.id, items: [] }); byUser.get(s.user_id).items.push(s); });
    const real = [...byUser.values()].sort((a, b) => (b.own ? 1 : 0) - (a.own ? 1 : 0) || b.items.at(-1).created_at.localeCompare(a.items.at(-1).created_at));
    groups = [...real, ...demoGroups()];
    render();
  }

  const CH = (d) => `<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  function arrows() {
    const sc = el.querySelector(".stories"); if (!sc) return;
    el.querySelector(".st-arrow.left").classList.toggle("hide", sc.scrollLeft < 8);
    el.querySelector(".st-arrow.right").classList.toggle("hide", sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 8);
  }
  function render() {
    el.innerHTML = `<div class="stories-wrap">
      <button class="st-arrow left hide" data-scroll="-1" aria-label="Previous stories">${CH("M15 5l-7 7 7 7")}</button>
      <div class="stories">
        <button class="story create" data-create aria-label="Create story">
          <span class="cr-top">${profile.avatar_url ? `<img src="${esc(profile.avatar_url)}" alt="" onerror="this.remove()">` : ""}<span class="cr-init">${profile.avatar_url ? "" : esc(profile.full_name[0].toUpperCase())}</span></span>
          <span class="cr-plus">${ic("plus", 20)}</span><b>Create story</b></button>
        ${groups.map((g, i) => { const last = g.items.at(-1); return `<button class="story" data-g="${i}" style="background-image:url('${esc(last.media_url)}'), linear-gradient(160deg,#8a4fe0,#330072)" aria-label="View story">
          <span class="ring">${avatarHTML(g.user, "avatar-sm")}</span><b>${esc(g.own ? "Your story" : g.user.full_name || g.user.name)}</b></button>`; }).join("")}
      </div>
      <button class="st-arrow right" data-scroll="1" aria-label="More stories">${CH("M9 5l7 7-7 7")}</button>
    </div>`;
    requestAnimationFrame(arrows);
  }

  /* ---------- Create ---------- */
  function createModal() {
    let m = document.getElementById("story-modal");
    if (!m) {
      m = document.createElement("div"); m.className = "modal"; m.id = "story-modal";
      m.innerHTML = `<div class="modal-box card"><div class="modal-head"><h3>Create story</h3><button class="icon-btn sm" id="st-close" aria-label="Close">${ic("close", 18)}</button></div>
        <div class="st-prev" id="st-prev"></div><input class="input" id="st-cap" maxlength="120" placeholder="Add a caption (optional)" style="margin:12px 0">
        <input type="file" id="st-file" accept="image/*" hidden>
        <div class="row-btns"><button class="btn btn-soft" id="st-change">Choose another photo</button><button class="btn btn-primary" id="st-share" style="flex:1">Share to story</button></div></div>`;
      document.body.appendChild(m);
      const close = () => { m.classList.remove("open"); if (pick) URL.revokeObjectURL(pick.url); pick = null; };
      m.addEventListener("click", (e) => { if (e.target === m) close(); });
      m.querySelector("#st-close").onclick = close;
      m.querySelector("#st-change").onclick = () => m.querySelector("#st-file").click();
      m.querySelector("#st-file").onchange = (e) => { choose(e.target.files[0]); e.target.value = ""; };
      m.querySelector("#st-share").onclick = async () => {
        if (!pick) return toast("Choose a photo first", "error");
        const btn = m.querySelector("#st-share"); btn.disabled = true; btn.textContent = "Sharing…";
        try {
          const ext = (pick.file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
          const path = `${user.id}/${Date.now()}.${ext}`;
          const up = await sb.storage.from("story-media").upload(path, pick.file, { contentType: pick.file.type, cacheControl: "3600" });
          if (up.error) throw up.error;
          const url = sb.storage.from("story-media").getPublicUrl(path).data.publicUrl;
          const ins = await sb.from("stories").insert({ user_id: user.id, media_url: url, caption: m.querySelector("#st-cap").value.trim() });
          if (ins.error) throw ins.error;
          close(); m.querySelector("#st-cap").value = ""; toast("Story shared! It lasts 24 hours.", "success"); load();
        } catch (err) { toast("Could not share story: " + (err.message || err), "error"); }
        btn.disabled = false; btn.textContent = "Share to story";
      };
    }
    return m;
  }
  function choose(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Please choose an image", "error");
    if (file.size > 10 * 1048576) return toast("Image is too large (max 10 MB)", "error");
    if (pick) URL.revokeObjectURL(pick.url);
    pick = { file, url: URL.createObjectURL(file) };
    document.getElementById("st-prev").innerHTML = `<img src="${pick.url}" alt="Story preview">`;
  }
  function openCreate() {
    const m = createModal(); m.classList.add("open");
    if (!pick) { document.getElementById("st-prev").innerHTML = '<p class="muted" style="text-align:center;padding:40px 10px">Pick a photo to share for 24 hours.</p>'; m.querySelector("#st-file").click(); }
  }

  /* ---------- Viewer ---------- */
  function viewer() {
    let v = document.getElementById("story-viewer");
    if (!v) {
      v = document.createElement("div"); v.id = "story-viewer"; v.className = "sv"; document.body.appendChild(v);
      v.addEventListener("click", async (e) => {
        if (e.target.closest("[data-close]") || e.target === v) return closeViewer();
        const n = e.target.closest("[data-n]"); if (n) return step(+n.dataset.n);
        if (e.target.closest("[data-del]")) {
          const it = cur.g.items[cur.i];
          if (!confirm("Delete this story?")) return;
          const { error } = await sb.from("stories").delete().eq("id", it.id);
          if (error) return toast("Could not delete: " + error.message, "error");
          const path = decodeURIComponent((it.media_url.split("/story-media/")[1] || "").split("?")[0]);
          if (path) sb.storage.from("story-media").remove([path]);
          closeViewer(); toast("Story deleted", "success"); load();
        }
      });
      document.addEventListener("keydown", (e) => { if (!cur) return; if (e.key === "Escape") closeViewer(); if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); });
    }
    return v;
  }
  function closeViewer() { clearTimeout(timer); cur = null; const v = document.getElementById("story-viewer"); if (v) v.classList.remove("open"); }
  function step(d) {
    const n = cur.i + d;
    if (n >= cur.g.items.length) { const next = groups.indexOf(cur.g) + 1; return next < groups.length ? open(next) : closeViewer(); }
    if (n < 0) return show(); cur.i = n; show();
  }
  function show() {
    const v = viewer(), it = cur.g.items[cur.i], u = cur.g.user;
    v.classList.add("open");
    v.innerHTML = `<div class="sv-box">
      <div class="sv-bars">${cur.g.items.map((_, k) => `<i class="${k < cur.i ? "done" : k === cur.i ? "run" : ""}"></i>`).join("")}</div>
      <div class="sv-head">${avatarHTML(u)}<div><b>${esc(u.full_name || u.name)}</b><small>${it.demo ? timeAgo(it.created_at) : timeAgo(it.created_at)} · ${expiresIn(it.expires_at)}</small></div>
        ${cur.g.own ? `<button class="icon-btn sm" data-del aria-label="Delete story">${ic("trash", 18)}</button>` : ""}<button class="icon-btn sm" data-close aria-label="Close">${ic("close", 18)}</button></div>
      <img class="sv-img" src="${esc(it.media_url)}" alt="Story">
      ${it.caption ? `<div class="sv-cap">${esc(it.caption)}</div>` : ""}
      <button class="sv-nav prev" data-n="-1" aria-label="Previous"></button><button class="sv-nav next" data-n="1" aria-label="Next"></button></div>`;
    clearTimeout(timer); timer = setTimeout(() => step(1), 5000);
  }
  function open(i) { cur = { g: groups[i], i: 0 }; show(); }

  function init(opts) {
    user = opts.user; profile = opts.profile; el = opts.el;
    let drag = null, suppress = false;
    el.addEventListener("click", (e) => {
      if (suppress) return;
      const arr = e.target.closest("[data-scroll]");
      if (arr) return el.querySelector(".stories").scrollBy({ left: +arr.dataset.scroll * 420, behavior: "smooth" });
      if (e.target.closest("[data-create]")) return openCreate();
      const b = e.target.closest("[data-g]"); if (b) open(+b.dataset.g);
    });
    el.addEventListener("scroll", arrows, true);
    window.addEventListener("resize", arrows);
    // mouse drag-to-slide (touch screens slide natively)
    el.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button !== 0) return; const sc = e.target.closest(".stories"); if (sc) drag = { sc, x: e.clientX, left: sc.scrollLeft, moved: false }; });
    window.addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 5) { drag.moved = true; drag.sc.classList.add("drag"); } if (drag.moved) drag.sc.scrollLeft = drag.left - dx; });
    window.addEventListener("pointerup", () => { if (!drag) return; const d = drag; drag = null; d.sc.classList.remove("drag"); if (d.moved) { suppress = true; setTimeout(() => (suppress = false), 60); } });
    load();
  }
  return { init };
})();