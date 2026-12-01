// Settings: edit profile details, profile picture, cover photo, password, log out.
(async function () {
  const { user, profile } = await PPIS.initProtected("settings");
  const { esc, ic, toast, avatarHTML } = PPIS;
  const root = document.getElementById("settings-root");
  let me = profile;

  root.innerHTML = `
    <h1>Settings</h1>
    <section class="card set-card"><h3>Profile pictures</h3>
      <div class="set-cover" id="cover-prev"></div>
      <div class="set-media"><div id="avatar-prev">${avatarHTML(me, "avatar-lg")}</div>
        <div class="row-btns"><button class="btn btn-soft" id="pick-avatar">Change profile picture</button><button class="btn btn-soft" id="pick-cover">Change cover photo</button></div></div>
      <input type="file" id="file-avatar" accept="image/*" hidden><input type="file" id="file-cover" accept="image/*" hidden>
    </section>
    <section class="card set-card"><h3>Profile information</h3>
      <div id="info-msg" class="form-msg"></div>
      <form id="info-form" novalidate>
        <div class="field"><label>Full name</label><input class="input" name="full_name" maxlength="60" value="${esc(me.full_name)}"></div>
        <div class="field"><label>Username</label><input class="input" name="username" maxlength="20" value="${esc(me.username)}"><div class="hint">3–20 characters: letters, numbers, _ or .</div></div>
        <div class="field"><label>Bio</label><textarea class="input" name="bio" maxlength="300">${esc(me.bio || "")}</textarea></div>
        <div class="field"><label>Location</label><input class="input" name="location" maxlength="60" value="${esc(me.location || "")}"></div>
        <div class="field"><label>Email</label><input class="input" value="${esc(me.email || user.email)}" disabled></div>
        <button class="btn btn-primary" type="submit">Save changes</button>
      </form>
    </section>
    <section class="card set-card"><h3>Account</h3>
      <div id="pw-msg" class="form-msg"></div>
      <form id="pw-form" novalidate>
        <div class="row-2"><div class="field"><label>New password</label><input class="input" type="password" name="pw" autocomplete="new-password" placeholder="Min. 6 characters"></div>
        <div class="field"><label>Confirm password</label><input class="input" type="password" name="pw2" autocomplete="new-password"></div></div>
        <button class="btn btn-soft" type="submit">Change password</button>
      </form>
      <hr style="border:0;border-top:1px solid rgba(51,0,114,.12);margin:18px 0">
      <button class="btn btn-danger" id="logout-2">Log out</button>
    </section>`;

  const $ = (id) => document.getElementById(id);
  const setCover = (url) => { $("cover-prev").style.backgroundImage = url ? `url('${url}')` : ""; };
  setCover(me.cover_url);
  const show = (id, text, type) => { const m = $(id); m.textContent = text; m.className = "form-msg " + type; };

  async function upload(file, kind) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Please choose an image file", "error");
    if (file.size > 5 * 1048576) return toast("Image is too large (max 5 MB)", "error");
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${user.id}/${kind}-${Date.now()}.${ext}`;
    toast("Uploading…");
    const up = await sb.storage.from("profile-pictures").upload(path, file, { contentType: file.type, cacheControl: "3600" });
    if (up.error) return toast("Upload failed: " + up.error.message, "error");
    const url = sb.storage.from("profile-pictures").getPublicUrl(path).data.publicUrl;
    const col = kind === "avatar" ? "avatar_url" : "cover_url";
    const { error } = await sb.from("profiles").update({ [col]: url }).eq("id", user.id);
    if (error) return toast("Could not save: " + error.message, "error");
    me[col] = url;
    if (kind === "avatar") { $("avatar-prev").innerHTML = avatarHTML(me, "avatar-lg"); $("menu-btn").innerHTML = avatarHTML(me, "avatar-sm"); } else setCover(url);
    toast(kind === "avatar" ? "Profile picture updated" : "Cover photo updated", "success");
  }
  $("pick-avatar").onclick = () => $("file-avatar").click();
  $("pick-cover").onclick = () => $("file-cover").click();
  $("file-avatar").onchange = (e) => { upload(e.target.files[0], "avatar"); e.target.value = ""; };
  $("file-cover").onchange = (e) => { upload(e.target.files[0], "cover"); e.target.value = ""; };

  $("info-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button");
    const full_name = f.full_name.value.trim(), username = f.username.value.trim().toLowerCase();
    if (full_name.length < 2) return show("info-msg", "Please enter your full name.", "error");
    if (!/^[a-z0-9_.]{3,20}$/.test(username)) return show("info-msg", "Username must be 3–20 characters: letters, numbers, _ or .", "error");
    btn.disabled = true;
    const { error } = await sb.from("profiles").update({ full_name, username, bio: f.bio.value.trim(), location: f.location.value.trim() }).eq("id", user.id);
    btn.disabled = false;
    if (error) return show("info-msg", error.code === "23505" ? "That username is already taken." : error.message, "error");
    Object.assign(me, { full_name, username, bio: f.bio.value.trim(), location: f.location.value.trim() });
    show("info-msg", "Profile saved.", "success");
  });

  $("pw-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, pw = f.pw.value;
    if (pw.length < 6) return show("pw-msg", "Password must be at least 6 characters.", "error");
    if (pw !== f.pw2.value) return show("pw-msg", "Passwords do not match.", "error");
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) return show("pw-msg", error.message, "error");
    f.reset(); show("pw-msg", "Password changed.", "success");
  });

  $("logout-2").onclick = async () => { await sb.auth.signOut(); location.href = "login.html"; };
  PPIS.hideLoader(900);
})();