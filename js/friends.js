// Friends page: requests, sent requests, friends, and people you may know.
(async function () {
  const { user } = await PPIS.initProtected("friends");
  const { esc, toast, avatarHTML } = PPIS;
  const root = document.getElementById("friends-root");
  const PCOLS = "id,username,full_name,avatar_url";
  let rels = [], q = "";

  const link = (p) => `profile.html?u=${encodeURIComponent(p.username)}`;
  const card = (p, actions) => `<div class="card f-card"><a href="${link(p)}">${avatarHTML(p, "avatar-lg")}</a>
    <a class="f-name" href="${link(p)}">${esc(p.full_name)}</a><small>@${esc(p.username)}</small><div class="f-actions">${actions}</div></div>`;
  const section = (title, list, empty) => `<h2 class="sec">${title} <span class="count">${list.length}</span></h2>` +
    (list.length ? `<div class="f-grid">${list.join("")}</div>` : `<p class="empty-line">${empty}</p>`);

  async function load() {
    const { data, error } = await sb.from("friendships")
      .select(`id,requester_id,addressee_id,status,requester:profiles!requester_id(${PCOLS}),addressee:profiles!addressee_id(${PCOLS})`)
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);
    if (error) { root.innerHTML = `<p class="empty-line">Could not load friends: ${esc(error.message)}</p>`; PPIS.hideLoader(800); return; }
    rels = data;
    const clean = q.replace(/[,()%*]/g, " ").trim();
    let req = sb.from("profiles").select(PCOLS).neq("id", user.id).order("created_at", { ascending: false }).limit(60);
    if (clean) req = req.or(`full_name.ilike.%${clean}%,username.ilike.%${clean}%`);
    const { data: people } = await req;

    const match = (p) => !clean || (p.full_name + " " + p.username).toLowerCase().includes(clean.toLowerCase());
    const incoming = rels.filter((r) => r.status === "pending" && r.addressee_id === user.id && match(r.requester));
    const outgoing = rels.filter((r) => r.status === "pending" && r.requester_id === user.id && match(r.addressee));
    const friends = rels.filter((r) => r.status === "accepted" && match(r.requester_id === user.id ? r.addressee : r.requester));
    const related = new Set(rels.map((r) => (r.requester_id === user.id ? r.addressee_id : r.requester_id)));
    const suggestions = (people || []).filter((p) => !related.has(p.id));

    root.innerHTML =
      (incoming.length || !clean ? section("Friend requests", incoming.map((r) => card(r.requester,
        `<button class="btn btn-primary" data-act="accept" data-id="${r.id}">Confirm</button><button class="btn btn-soft" data-act="remove" data-id="${r.id}">Delete</button>`)), "No pending requests.") : "") +
      (outgoing.length ? section("Requests you sent", outgoing.map((r) => card(r.addressee,
        `<button class="btn btn-soft" data-act="remove" data-id="${r.id}">Cancel request</button>`)), "") : "") +
      section("Your friends", friends.map((r) => { const p = r.requester_id === user.id ? r.addressee : r.requester;
        return card(p, `<a class="btn btn-primary" href="messages.html?u=${encodeURIComponent(p.username)}">Message</a><button class="btn btn-soft" data-act="unfriend" data-id="${r.id}">Unfriend</button>`); }),
        "You have no friends yet. Add someone below.") +
      section(clean ? "People" : "People you may know", suggestions.map((p) => card(p,
        `<button class="btn btn-primary" data-act="add" data-uid="${p.id}">Add friend</button>`)), clean ? "No people found." : "No one else has joined yet.");
    PPIS.hideLoader(900);
  }

  root.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const act = b.dataset.act, id = b.dataset.id;
    if (act === "unfriend" && !confirm("Remove this friend?")) return;
    b.disabled = true;
    try {
      if (act === "add") { await Social.request(user.id, b.dataset.uid); toast("Friend request sent", "success"); }
      else if (act === "accept") { await Social.accept(rels.find((r) => r.id === id), user.id); toast("You are now friends", "success"); }
      else { await Social.remove(id); }
      await load();
    } catch (err) { toast(err.message || "Something went wrong", "error"); b.disabled = false; }
  });

  let t; document.getElementById("people-q").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value; load(); }, 250); });
  let rt; sb.channel("friends-" + user.id).on("postgres_changes", { event: "*", schema: "public", table: "friendships" }, () => { clearTimeout(rt); rt = setTimeout(load, 300); }).subscribe();
  load();
})();