"""python tests/yup3d_files.py [--check]: writes into yup3d/sw.js which files the 3D game keeps for playing without a network. Run it after every change."""
import hashlib, pathlib, re, sys

root = pathlib.Path(__file__).resolve().parent.parent
sw = root / "yup3d/sw.js"
files = sorted(p for p in (root / "yup3d").iterdir() if p.is_file() and p != sw)
files += [root / "engine/esca.wasm.gz", root / "engine/stockfish-19-lite-single.js", root / "engine/stockfish-19-lite-single.wasm", root / "yup/chess.mjs", root / "yup/yup.mjs", root / "vendor/cm-chessboard/assets/pieces/standard.svg"]
name = lambda p: p.name if p.parent.name == "yup3d" else "../" + p.relative_to(root).as_posix()
listed = {name(p): hashlib.sha256(p.read_bytes()).hexdigest()[:16] for p in files}
version = hashlib.sha256(repr(sorted(listed.items())).encode()).hexdigest()[:12]
old = sw.read_bytes().decode()
new = re.sub(r"const FILES = \{.*?\};", lambda m: "const FILES = {\n" + ",\n".join(f"  '{k}': '{v}'" for k, v in listed.items()) + "\n};", old, count=1, flags=re.S)
new = re.sub(r"NAME = PREFIX \+ '[^']*'", f"NAME = PREFIX + '{version}'", new, count=1)
if "--check" in sys.argv:
    sys.exit(0 if old == new else "yup3d/sw.js is out of date: run python tests/yup3d_files.py")
sw.write_bytes(new.encode())
print(len(listed), "files,", sum(p.stat().st_size for p in files) // 1024, "KB, version", version)
