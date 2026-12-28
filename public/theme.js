try {
  const theme = localStorage.getItem("rigpilot-theme");
  if (theme === "light" || theme === "dark") {
    document.documentElement.dataset.theme = theme;
  }
} catch {
  // The default theme remains available if storage is disabled.
}
