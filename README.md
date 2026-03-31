# ⚡ rern

Instant live-reload dev server for static HTML/CSS/JS projects.  
No config. No subcommands. Just point it at a file.

```bash
rern index.html
```

---

## Install

```bash
npm install -g rern
```

Or use without installing:

```bash
npx rern index.html
```

---

## Usage

```bash
rern <entry-file> [options]
```

### Examples

```bash
rern index.html                  # serve + live reload + open browser
rern index.html --port 8080      # custom port
rern index.html --no-open        # don't auto-open browser
rern index.html --no-reload      # plain static server, no reload
```

---

## Options

| Flag | Default | Description |
|---|---|---|
| `--port <port>` | `3000` | Preferred port (auto-increments if busy) |
| `--no-open` | *(opens by default)* | Skip browser auto-open |
| `--no-reload` | *(reload on by default)* | Disable live-reload |

---

## Features

- ⚡ **Instant live reload** via WebSockets — no polling
- 📁 **Serves any static directory** — HTML, CSS, JS, images, fonts
- 🌐 **LAN access** — network URL for testing on phones/tablets
- 🔄 **Auto port fallback** — switches if 3000 is busy
- 🎨 **Colored terminal output**
- 🛑 **Graceful shutdown** on Ctrl+C

---

## Requirements

Node.js `>= 18`

---

## License

MIT © [xklaim](https://github.com/xklaim)
