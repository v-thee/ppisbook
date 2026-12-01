// Login + registration (Supabase Auth). Used by login.html and register.html.
(async function () {
  const { data: { session } } = await sb.auth.getSession();
  if (session) {
    sessionStorage.setItem("ppisbook:show-loader", "1");
    location.replace("index.html");
    return;
  }
  PPIS.hideLoader();

  const msg = document.getElementById("form-msg");
  const show = (text, type) => { msg.textContent = text; msg.className = "form-msg " + type; };
  const busy = (btn, on, label) => { btn.disabled = on; btn.textContent = on ? "Please wait…" : label; };

  const loginForm = document.getElementById("login-form");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = loginForm.email.value.trim(), password = loginForm.password.value;
      const btn = loginForm.querySelector("button[type=submit]");
      if (!/^\S+@\S+\.\S+$/.test(email)) return show("Enter a valid email address.", "error");
      if (!password) return show("Enter your password.", "error");
      busy(btn, true);
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { busy(btn, false, "Log in"); return show(error.message === "Email not confirmed" ? "Please confirm your email first, then log in." : "Incorrect email or password.", "error"); }
      show("Welcome back!", "success");
      sessionStorage.setItem("ppisbook:show-loader", "1");
      location.href = "index.html";
    });
  }

  const regForm = document.getElementById("register-form");
  if (regForm) {
    regForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const full_name = regForm.full_name.value.trim();
      const username = regForm.username.value.trim().toLowerCase();
      const email = regForm.email.value.trim();
      const password = regForm.password.value, confirm = regForm.confirm.value;
      const btn = regForm.querySelector("button[type=submit]");
      if (full_name.length < 2) return show("Please enter your full name.", "error");
      if (!/^[a-z0-9_.]{3,20}$/.test(username)) return show("Username must be 3–20 characters: letters, numbers, _ or .", "error");
      if (!/^\S+@\S+\.\S+$/.test(email)) return show("Enter a valid email address.", "error");
      if (password.length < 6) return show("Password must be at least 6 characters.", "error");
      if (password !== confirm) return show("Passwords do not match.", "error");
      busy(btn, true);
      const { data: taken } = await sb.from("profiles").select("id").eq("username", username).maybeSingle();
      if (taken) { busy(btn, false, "Create account"); return show("That username is already taken.", "error"); }
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name, username } } });
      if (error) { busy(btn, false, "Create account"); return show(error.message, "error"); }
      if (data.session) {
        show("Account created! Redirecting…", "success");
        sessionStorage.setItem("ppisbook:show-loader", "1");
        location.href = "index.html";
      }
      else { busy(btn, false, "Create account"); show("Account created! Check your email to confirm, then log in.", "success"); }
    });
  }
})();