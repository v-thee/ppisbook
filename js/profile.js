// Profile page: cover, avatar, intro, friend actions, and the user's posts.
(async function () {
  const params = new URLSearchParams(location.search);
  const { user, profile: me } = await PPIS.initProtected("profile");
  const { esc, ic, toast, avatarHTML, timeAgo } = PPIS;
  const root = document.getElementById("profile-root");
  const EMOJI = { like: "👍", love: "❤️", haha: "😆", wow: "😮", sad: "😢", angry: "😡" };
  const uname = (params.get("u") || me.username).toLowerCase();

  const { data: savedProfile } = await sb.from("profiles").select("*").eq("username", uname).maybeSingle();
  const demoKey = Object.keys(DEMO_USERS).find((key) => DEMO_USERS[key].username === uname);
  const demoUser = demoKey ? DEMO_USERS[demoKey] : null;
  const isDemoProfile = !savedProfile && Boolean(demoUser);
  const p = savedProfile || (demoUser ? {
    full_name: demoUser.name,
    username: demoUser.username,
    avatar_url: demoUser.avatar_url,
    created_at: null,
  } : null);
  if (!p) {
    root.innerHTML = `<div class="card empty">${ic("user", 44)}<h3>Profile not found</h3><p>This person doesn't exist or the link is wrong.</p><a class="btn btn-primary" href="index.html">Back to Home</a></div>`;
    PPIS.hideLoader(800); return;
  }
  document.title = p.full_name + " — PPISBOOK";
  const own = !isDemoProfile && p.id === user.id;
  let rel = own || isDemoProfile ? null : await Social.relation(user.id, p.id);
  let followers = isDemoProfile ? (demoUser.followers_count || 0) : 0, following = false;
  if (!isDemoProfile) {
    const [followerResult, followResult] = await Promise.all([
      sb.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", p.id),
      own ? Promise.resolve({ data: null, error: null }) : sb.from("follows").select("follower_id").eq("follower_id", user.id).eq("following_id", p.id).maybeSingle(),
    ]);
    if (followerResult.error) toast("Could not load followers: " + followerResult.error.message, "error");
    else followers = followerResult.count || 0;
    if (followResult.error) toast("Could not load follow status: " + followResult.error.message, "error");
    else following = !!followResult.data;
  }
  const compact = (n) => {
    const format = (value) => value.toFixed(1).replace(/\.0$/, "");
    if (n >= 1000000) return format(n / 1000000) + "m";
    if (n >= 1000) {
      const thousands = n / 1000;
      return thousands >= 999.95 ? "1m" : format(thousands) + "k";
    }
    return String(n);
  };
  const displayFollowers = () => p.custom_followers_count == null ? followers : Number(p.custom_followers_count);
  const followersText = () => `${compact(displayFollowers())} follower${displayFollowers() === 1 ? "" : "s"}`;
  const showFollowers = p.show_followers !== false;
  const showRel = p.show_relationship !== false;
  const followBtn = () => `<button class="btn ${following ? "btn-soft" : "btn-primary"}" data-act="follow">${following ? ic("check", 18) + " Following" : ic("plus", 18) + " Follow"}</button>`;
  async function toggleFollow(b) {
    b.disabled = true;
    try {
      if (following) {
        const { error } = await sb.from("follows").delete().eq("follower_id", user.id).eq("following_id", p.id);
        if (error) throw error; following = false; followers = Math.max(0, followers - 1);
      } else {
        const { error } = await sb.from("follows").insert({ follower_id: user.id, following_id: p.id });
        if (error) throw error; following = true; followers += 1;
        sb.from("notifications").insert({ user_id: p.id, actor_id: user.id, type: "follow" }).then(() => {});
      }
      document.getElementById("p-actions").innerHTML = actionsHTML();
      const fc = document.getElementById("p-followers"); if (fc) fc.textContent = followersText();
    } catch (err) { toast(err.message || "Could not update follow", "error"); b.disabled = false; }
  }

  function actionsHTML() {
    if (own) return `<a class="btn btn-primary" href="settings.html">${ic("settings", 18)} Edit profile</a>`;
    if (isDemoProfile) return "";
    const msg = `<a class="btn btn-soft" href="messages.html?u=${encodeURIComponent(p.username)}">${ic("msg", 18)} Message</a>` + followBtn();
    if (rel.state === "friends") return `<button class="btn btn-soft" data-act="unfriend">${ic("check", 18)} Friends</button>${msg}`;
    if (rel.state === "sent") return `<button class="btn btn-soft" data-act="cancel">Cancel request</button>${msg}`;
    if (rel.state === "received") return `<button class="btn btn-primary" data-act="accept">Confirm request</button><button class="btn btn-soft" data-act="cancel">Delete</button>${msg}`;
    return `<button class="btn btn-primary" data-act="add">${ic("userplus", 18)} Add friend</button>${msg}`;
  }
  const joined = p.created_at
    ? new Date(p.created_at).toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : "";

  root.innerHTML = `
    <section class="card p-top">
      <div class="p-cover" style="${p.cover_url ? `background-image:url('${esc(p.cover_url)}')` : ""}"></div>
      <div class="p-head">
        ${avatarHTML(p, "p-avatar")}
        <div class="p-id"><h1>${esc(p.full_name)}${p.is_public_figure ? `<span class="vf big" title="Public figure">${ic("check", 14)}</span>` : ""}</h1><small>@${esc(p.username)}</small>
          <div class="p-tags">${p.is_public_figure ? `<span class="tag-pill">${ic("globe", 14)} Public figure</span>` : ""}${showFollowers || own ? `<span class="tag-pill" id="p-followers">${followersText()}</span>${own && !showFollowers ? '<span class="tag-pill muted">Hidden from others</span>' : ""}` : ""}</div></div>
        <div class="p-actions" id="p-actions">${actionsHTML()}</div>
      </div>
    </section>
    <div class="p-body">
      <aside class="card intro">
        <h3>Intro</h3>
        ${p.bio ? `<p>${esc(p.bio)}</p>` : own ? `<p class="muted">Add a bio in Settings.</p>` : ""}
        ${p.location ? `<p>${ic("globe", 18)}<span>Lives in ${esc(p.location)}</span></p>` : ""}
        ${p.relationship_status && (showRel || own) ? `<p>${ic("heart", 18)}<span>${esc(p.relationship_status)}${own && !showRel ? ' <em class="muted">(hidden from others)</em>' : ""}</span></p>` : ""}
        ${joined ? `<p>${ic("events", 18)}<span>Joined ${esc(joined)}</span></p>` : isDemoProfile ? `<p class="muted">Demo profile</p>` : ""}
        ${own ? `<p>${ic("user", 18)}<span>${esc(p.email || "")}</span></p>` : ""}
      </aside>
      <section class="p-posts" id="p-posts"><div class="card muted">Loading posts…</div></section>
    </div>`;

  document.getElementById("p-actions").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const act = b.dataset.act;
    if (act === "follow") return toggleFollow(b);
    if (act === "unfriend" && !confirm(`Remove ${p.full_name} from your friends?`)) return;
    b.disabled = true;
    try {
      if (act === "add") await Social.request(user.id, p.id);
      else if (act === "accept") await Social.accept(rel.row, user.id);
      else await Social.remove(rel.row.id);
      rel = await Social.relation(user.id, p.id);
      document.getElementById("p-actions").innerHTML = actionsHTML();
    } catch (err) { toast(err.message || "Something went wrong", "error"); b.disabled = false; }
  });

  /* ---------- Posts ---------- */
  function mediaHTML(media) {
    if (!media.length) return "";
    const show = media.slice(0, 4), extra = media.length - 4;
    return `<div class="m-grid n${show.length}">${show.map((m, i) => `<div class="m-item">${m.media_type === "video"
      ? `<video src="${esc(m.url)}" controls preload="metadata" playsinline></video>`
      : `<img src="${esc(m.url)}" alt="" loading="lazy" onerror="this.parentElement.classList.add('missing')">`}${i === 3 && extra > 0 ? `<div class="m-more">+${extra}</div>` : ""}</div>`).join("")}</div>`;
  }
  function postHTML(r) {
    const media = (r.post_media || []).sort((a, b) => a.created_at.localeCompare(b.created_at));
    const rx = r.reactions || [], cnt = {}; rx.forEach((x) => (cnt[x.type] = (cnt[x.type] || 0) + 1));
    const tops = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 3);
    const cc = r.comments?.[0]?.count || 0;
    return `<article class="card post" data-id="${r.id}">
      <header class="post-head">${avatarHTML(p)}<div class="post-who"><div class="post-byline"><strong>${esc(p.full_name)}</strong></div><span class="post-meta">${timeAgo(r.created_at)} · ${ic("globe", 12)}</span></div>
        ${own ? `<button class="icon-btn sm" data-del="${r.id}" title="Delete post" aria-label="Delete post">${ic("trash", 18)}</button>` : ""}</header>
      ${r.content ? `<div class="post-text">${esc(r.content)}</div>` : ""}${mediaHTML(media)}
      <div class="stats"><span class="rx">${tops.map((t) => `<i>${RX.icon(t, 22)}</i>`).join("")}${rx.length ? `<em>${rx.length}</em>` : ""}</span><span>${cc ? `${cc} comment${cc === 1 ? "" : "s"}` : ""}</span></div>
    </article>`;
  }
  function demoPostHTML(d, index) {
    const author = DEMO_USERS[d.user];
    const authorLink = `<a href="profile.html?u=${encodeURIComponent(author.username)}">${esc(author.name)}</a>`;
    const tagged = (d.tagged || []).map((key) => DEMO_USERS[key]).filter(Boolean);
    const taggedHTML = tagged.map((person) =>
      `<strong><a href="profile.html?u=${encodeURIComponent(person.username)}">${esc(person.name)}</a></strong>`
    ).join("");
    const media = (d.photos || []).map((url) => ({ url, media_type: "image" }));
    const comments = (d.comments?.length || 0) + (d.cextra || 0);
    return `<article class="card post" data-id="demo-${index}">
      <header class="post-head">${avatarHTML(author)}<div class="post-who">
        <div class="post-byline"><strong>${authorLink}</strong>${tagged.length ? `<span class="byline-with">is with</span>${taggedHTML}` : ""}</div>
        <span class="post-meta">${esc(d.time)} · ${ic("globe", 12)}</span></div>
      </header>
      ${d.text ? `<div class="post-text">${esc(d.text)}</div>` : ""}${mediaHTML(media)}
      <div class="stats"><span class="rx">${(d.tops || []).map((type) => `<i>${RX.icon(type, 22)}</i>`).join("")}${d.likes ? `<em>${d.likes.toLocaleString()}</em>` : ""}</span>
        <span>${comments ? `${comments} comments` : ""}${d.shares ? ` · ${d.shares} shares` : ""}</span></div>
    </article>`;
  }
  async function loadPosts() {
    const box = document.getElementById("p-posts");
    const demoPosts = demoKey
      ? DEMO_POSTS.map((post, index) => ({ post, index }))
        .filter(({ post }) => post.user === demoKey || (post.tagged || []).includes(demoKey))
      : [];
    if (isDemoProfile) {
      box.innerHTML = demoPosts.length
        ? demoPosts.map(({ post, index }) => demoPostHTML(post, index)).join("")
        : `<div class="card empty">${ic("photo", 40)}<h3>No posts yet</h3><p>Nothing here yet.</p></div>`;
      return;
    }
    const { data, error } = await sb.from("posts").select("id,content,created_at,post_media(url,media_type,created_at),reactions(type),comments(count)")
      .eq("user_id", p.id).order("created_at", { ascending: false }).limit(30);
    if (error) { box.innerHTML = `<div class="card muted">Could not load posts: ${esc(error.message)}</div>`; return; }
    const cards = [...data.map(postHTML), ...demoPosts.map(({ post, index }) => demoPostHTML(post, index))];
    box.innerHTML = cards.length ? cards.join("") : `<div class="card empty">${ic("photo", 40)}<h3>No posts yet</h3><p>${own ? "Share something from the Home page." : "Nothing here yet."}</p></div>`;
  }
  document.getElementById("p-posts").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-del]"); if (!b) return;
    if (!confirm("Delete this post? This cannot be undone.")) return;
    const art = b.closest(".post");
    const paths = [...art.querySelectorAll("img[src*='/post-media/'], video[src*='/post-media/']")].map((m) => decodeURIComponent(m.getAttribute("src").split("/post-media/")[1].split("?")[0]));
    const { error } = await sb.from("posts").delete().eq("id", b.dataset.del);
    if (error) return toast("Could not delete: " + error.message, "error");
    if (paths.length) sb.storage.from("post-media").remove(paths);
    art.remove(); toast("Post deleted", "success");
  });
  await loadPosts();
  PPIS.hideLoader(1000);
})();