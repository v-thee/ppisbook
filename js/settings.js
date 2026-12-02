// Settings: edit profile details, profile picture, cover photo, password, log out.
(async function () {
  const { user, profile } = await PPIS.initProtected("settings");
  const { esc, ic, toast, avatarHTML } = PPIS;
  const root = document.getElementById("settings-root");
  let me = profile;
  const REL = ["Single", "In a relationship", "Engaged", "Married", "In a civil union", "It's complicated", "Separated", "Divorced", "Widowed"];

  root.innerHTML = `
    <h1>Settings</h1>
    <section class="card set-card"><h3>Profile pictures</h3>
      <div class="set-cover" id="cover-prev"></div>
      <div class="set-media"><div id="avatar-prev">${avatarHTML(me, "avatar-lg")}</div>
        <div class="row-btns"><button class="btn btn-soft" id="pick-avatar">Change profile picture</button><button class="btn btn-soft" id="pick-cover">Change cover photo</button></div></div>
      <div class="upload-progress hidden" id="upload-progress" aria-live="polite">
        <div class="upload-progress-label"><span id="upload-progress-label">Uploading…</span><strong id="upload-progress-value">0%</strong></div>
        <progress id="upload-progress-bar" max="100" value="0" aria-label="Profile image upload progress"></progress>
      </div>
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
    <section class="card set-card"><h3>Profile display</h3>
      <div class="set-row"><div><b>Relationship status</b><small>Pick what appears on your profile.</small></div>
        <select class="input sel" id="rel-sel"><option value="">Prefer not to say</option>${REL.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join("")}</select></div>
      <div class="set-row"><div><b>Show relationship status</b><small>Visible to everyone who opens your profile.</small></div><label class="switch"><input type="checkbox" id="sw-rel"><span></span></label></div>
      <div class="set-row"><div><b>Show followers count</b><small id="fol-note">Followers are people who follow you.</small></div><label class="switch"><input type="checkbox" id="sw-fol"><span></span></label></div>
      <div class="set-row set-row-custom-count"><div><b>Custom follower count</b><small>Optional display override. Leave blank to use your real total; large counts display as k or m.</small></div>
        <form class="custom-follower-form" id="custom-followers-form"><input class="input" type="number" id="custom-followers" min="0" max="9007199254740991" step="1" aria-label="Custom follower count" placeholder="e.g. 5600"><button class="btn btn-soft" type="submit">Save</button></form></div>
      <div class="set-row"><div><b>Public figure</b><small>Adds a "Public figure" badge to your profile.</small></div><label class="switch"><input type="checkbox" id="sw-pf"><span></span></label></div>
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

  function setUploadProgress(kind, percent, label) {
    $("upload-progress").classList.remove("hidden");
    $("upload-progress-label").textContent = label || `Uploading ${kind === "avatar" ? "profile picture" : "cover photo"}…`;
    $("upload-progress-value").textContent = `${percent}%`;
    $("upload-progress-bar").value = percent;
  }
  function hideUploadProgress() {
    $("upload-progress").classList.add("hidden");
    $("upload-progress-bar").value = 0;
  }
  async function uploadToStorage(file, path, onProgress) {
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    const token = data.session?.access_token;
    if (!token) throw new Error("Your session expired. Please sign in again.");
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    const url = `${SUPABASE_URL}/storage/v1/object/profile-pictures/${encodedPath}`;

    await new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", url);
      request.setRequestHeader("Authorization", `Bearer ${token}`);
      request.setRequestHeader("apikey", SUPABASE_KEY);
      request.setRequestHeader("Content-Type", file.type);
      request.setRequestHeader("cache-control", "max-age=3600");
      request.setRequestHeader("x-upsert", "false");
      request.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
      });
      request.addEventListener("load", () => {
        if (request.status >= 200 && request.status < 300) return resolve();
        let message = request.responseText || `Storage returned status ${request.status}`;
        if (request.responseText) {
          try {
            const body = JSON.parse(request.responseText);
            message = body.message || body.error || message;
          } catch (parseError) {
            if (!(parseError instanceof SyntaxError)) return reject(parseError);
          }
        }
        reject(new Error(message));
      });
      request.addEventListener("error", () => reject(new Error("Network error while uploading.")));
      request.addEventListener("abort", () => reject(new Error("Upload was canceled.")));
      request.send(file);
    });
  }
  async function upload(file, kind) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Please choose an image file", "error");
    if (file.size > 5 * 1048576) return toast("Image is too large (max 5 MB)", "error");
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${user.id}/${kind}-${Date.now()}.${ext}`;
    const buttons = [$("pick-avatar"), $("pick-cover")];
    buttons.forEach((button) => { button.disabled = true; });
    setUploadProgress(kind, 0);
    try {
      await uploadToStorage(file, path, (percent) => setUploadProgress(kind, percent));
      setUploadProgress(kind, 100, "Saving profile…");
      const url = sb.storage.from("profile-pictures").getPublicUrl(path).data.publicUrl;
      const col = kind === "avatar" ? "avatar_url" : "cover_url";
      const { error } = await sb.from("profiles").update({ [col]: url }).eq("id", user.id);
      if (error) throw error;
      me[col] = url;
      if (kind === "avatar") { $("avatar-prev").innerHTML = avatarHTML(me, "avatar-lg"); $("menu-btn").innerHTML = avatarHTML(me, "avatar-sm"); } else setCover(url);
      toast(kind === "avatar" ? "Profile picture updated" : "Cover photo updated", "success");
    } catch (error) {
      toast("Upload failed: " + (error.message || error), "error");
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
      hideUploadProgress();
    }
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

  // ----- profile display toggles (save instantly) -----
  $("rel-sel").value = me.relationship_status || "";
  $("sw-rel").checked = me.show_relationship !== false;
  $("sw-fol").checked = me.show_followers !== false;
  $("sw-pf").checked = !!me.is_public_figure;
  $("custom-followers").value = me.custom_followers_count ?? "";
  sb.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", user.id).then(({ count, error }) => {
    if (error) {
      $("fol-note").textContent = "Could not load your real follower count. Run the Stage 6 SQL first.";
      return toast("Could not load follower count: " + error.message, "error");
    }
    $("fol-note").textContent = `You have ${count || 0} real follower${count === 1 ? "" : "s"}. A custom count changes only the number displayed on your profile.`;
  });
  async function saveDisp(fields, undo) {
    const { error } = await sb.from("profiles").update(fields).eq("id", user.id);
    if (error) { undo(); return toast("Could not save: " + error.message + " (run the Stage 6 SQL first)", "error"); }
    Object.assign(me, fields); toast("Saved", "success");
  }
  $("rel-sel").onchange = (e) => { const prev = me.relationship_status || ""; saveDisp({ relationship_status: e.target.value }, () => (e.target.value = prev)); };
  $("sw-rel").onchange = (e) => saveDisp({ show_relationship: e.target.checked }, () => (e.target.checked = !e.target.checked));
  $("sw-fol").onchange = (e) => saveDisp({ show_followers: e.target.checked }, () => (e.target.checked = !e.target.checked));
  $("sw-pf").onchange = (e) => saveDisp({ is_public_figure: e.target.checked }, () => (e.target.checked = !e.target.checked));
  $("custom-followers-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("custom-followers");
    const value = input.value.trim() === "" ? null : Number(input.value);
    if (value !== null && (!Number.isSafeInteger(value) || value < 0)) {
      return toast("Enter a whole follower count of 0 or more.", "error");
    }
    const previous = me.custom_followers_count ?? "";
    saveDisp({ custom_followers_count: value }, () => { input.value = previous; });
  });

  $("logout-2").onclick = async () => { await sb.auth.signOut(); location.href = "login.html"; };
  PPIS.hideLoader(900);
})();