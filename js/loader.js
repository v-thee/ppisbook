(() => {
  const showLoader =
    sessionStorage.getItem("ppisbook:system-opened") !== "1" ||
    sessionStorage.getItem("ppisbook:show-loader") === "1";

  sessionStorage.setItem("ppisbook:system-opened", "1");
  sessionStorage.removeItem("ppisbook:show-loader");

  if (!showLoader) document.documentElement.classList.add("skip-loader");
})();
