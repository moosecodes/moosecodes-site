// The contact form on every design (site/assemble.py adds it). It posts to
// /api/contact, which emails the message (contact/server.py). Without this script
// the form still works as a plain post; with it, the page stays put and says how
// it went. No innerHTML: the page runs under Trusted Types.
for (const form of document.querySelectorAll("form.mc-contact")) {
  const opened = performance.now();
  const status = form.querySelector(".mc-contact-status");
  const button = form.querySelector('button[type="submit"]');
  const box = form.closest("details");
  form.querySelector(".mc-contact-close")?.addEventListener("click", () => {
    box.open = false;
    box.querySelector("summary").focus();
  });
  box?.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && box.open) {
      box.open = false;
      box.querySelector("summary").focus();
    }
  });
  const say = (state, text) => {
    form.dataset.state = state;
    status.textContent = text;
  };
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.elapsed = Math.round(performance.now() - opened);
    button.disabled = true;
    say("sending", "Sending…");
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(data),
      });
      const reply = await response.json().catch(() => ({}));
      if (response.ok) {
        form.reset();
        say("sent", reply.message || "Thanks! Your message is on its way.");
      } else {
        say("error", reply.message || "The message couldn't be sent. Please try again later.");
      }
    } catch {
      say("error", "The message couldn't be sent. Please check your connection and try again.");
    } finally {
      button.disabled = false;
    }
  });
}
