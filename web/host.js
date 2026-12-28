// Loads the Blood module and shows its text on the page.
const heading = document.getElementById("heading");

// Calls a Blood function that writes UTF-8 to a buffer and returns its length.
function readText(app, write, capacity = 1024) {
  const ptr = app.blood_alloc(capacity, 1) >>> 0;
  if (ptr === 0) throw new Error("Blood is out of memory");
  try {
    const length = write(ptr, capacity) >>> 0;
    if (length === 0) throw new Error("Blood returned no text");
    return new TextDecoder().decode(new Uint8Array(app.memory.buffer, ptr, length));
  } finally {
    app.blood_free(ptr, capacity);
  }
}

try {
  const { instance } = await WebAssembly.instantiateStreaming(
    fetch(new URL("./app.wasm", import.meta.url)),
  );
  const app = instance.exports;
  app.__wasm_call_ctors?.();
  heading.textContent = readText(app, app.app_heading);
} catch (error) {
  // Keep the site's name on screen if WebAssembly is unavailable.
  heading.textContent = document.title;
  console.error("Could not start the Blood app:", error);
}
