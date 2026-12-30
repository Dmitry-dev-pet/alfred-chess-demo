# Alfred Chess Demo

A free experimental standalone chess board. Esca checks every move and calculates positional facts; Stockfish 19 Lite is the local opponent. All game processing is in the browser. No account, server-side game, API key, AI subscription, or remote chess endpoint is required. The current demo is not yet an AI-language-model coach. A modern HTTPS browser with WebAssembly, gzip DecompressionStream, Workers and Web Locks is required. See [credits and third-party licenses](credits.html).

## Open-source board interface

The interface uses **cm-chessboard 8.15.8**, pinned to upstream commit `1a9e26a7de5fe2830a2d43a7a8bf25cc7afb60f5`. Its JavaScript, CSS and SVG assets are served locally; no CDN, package installation or runtime build is required. The board displays the position and accepts gestures. Esca remains the source of legal moves; the saved game is committed before the board is updated. The browser storage key remains `alfred-chess-demo.v1` so existing games carry over.

The board code and CSS are MIT. The unchanged Wikimedia Standard piece sprite (Cburnett, Rfc1394; adapted by shaack) and marker sprite (shaack) are separately CC BY-SA 3.0. Their author notices, complete license text, source references and hashes are included in [credits](credits.html) and [vendor provenance](vendor/cm-chessboard/PROVENANCE.json). Third-party licenses do not license unrelated Alfred software.

## Yup, the opponent (`yup/`)

The first page with Yup, a flat board beside his photographs, is replaced by the game in 3D: `/alfred-chess-demo/yup/` now forwards to `/alfred-chess-demo/yup3d/`. The 3D game still uses `chess.mjs` (state and rules) and `yup.mjs` (memory and lines) from here; `app.mjs`, `styles.css`, `faces/` and `tests/yup_game.py` belong to the replaced page and are no longer in use.

Yup plays Black. While the position is known, he plays a move that strong players have played before him, the more common the more likely; the number of games that reached the position is on the screen. When that memory ends he says so and plays on alone, with Stockfish weakened by the slider. For this the moves of the game go to `explorer.lichess.ovh/masters`; if the database is unreachable he says his memory is silent and plays alone. The demo itself makes no remote requests. **Run locally:** `python tests/serve.py`.

## Yup in 3D (`yup3d/`)

`/alfred-chess-demo/yup3d/` is a game against Yup who sits at the board and moves his pieces with his own hand. The browser draws him itself (WebGL 2, no libraries). Rules, memory and engine are those of `yup/`; the game is kept apart, under its own key in this browser. Touch a piece, then a square.

No movement is recorded. `plan.mjs` works out each move in a Worker: where the hand takes the piece, how high it carries it over the others, how far the body leans, where the elbow goes. `life.mjs` adds breath, eyes and blinks. `hands.json` holds the skeleton and the grips, fitted beforehand by the skin for every kind of piece at 20 places of the table. If a plan fails, the piece goes by itself and the game goes on.

Yup is a trainer. Before he answers, `mind.mjs` (one Stockfish for the whole game) compares the player's move with the best one. A gross mistake stops the game: he reaches for the piece, asks a question, and the player takes the move back or leaves it. Otherwise he says a word about the move and about his own. `coach.mjs` holds the thresholds, the reasons and the phrases: they are written beforehand and filled from the board, there is no language model. "Подскажи" says where to look, the second press shows the move. After the game he names one or two decisive moves. His notes are kept in this browser under a key of their own.

While the player thinks, the engine goes on thinking about the same position (up to 9 seconds) and gives way as soon as it is needed. The button «Разбери позицию» asks for an analysis: who stands better and why, what Yup threatens, what to play; then he plays the line with his own hand and puts the pieces back. The moves and the count are the engine's, the reasons come from rules in `study.mjs`; where no rule speaks he shows the moves instead of inventing a reason.

One board, two sets of pieces. The board is the magnetic one of a chess class, drawn by `magnet.mjs` after photographs: a pine frame, letters on all sides. On it stand carved pieces or flat ones cut out of plastic, on magnets; the arrow button changes the set in the middle of a game, and the choice is kept. Yup takes the carved ones between his fingers and leads the flat ones over the board with his finger tips. `keys.mjs`: the arrow keys lead a frame over the squares, Enter takes and puts.

The camera goes round the table: a finger leads it (full circle, and from a low view up to straight above), two fingers or the wheel bring it nearer, «Вернуть вид» or two touches beside the board bring the usual view back. A short touch is still a touch, so one can move from any side. Yup looks for the camera with his eyes unless it is behind him.

Without a network: `sw.js` keeps every file of the 3D game (about 5 MB) in the browser, so it opens and plays offline, and can be put on the home screen. Only the memory of masters' games (Lichess) needs a network. After any change of a kept file run `python tests/yup3d_files.py`: it writes the list and the numbers of the files into `sw.js`.

Checks: `node tests/yup3d_moves.mjs` plays random carries and measures reach, depth and speed; `python tests/yup3d_game.py tap|special|yup|save|trap|coach|study|views|turn|offline CHROME BASE` plays in a real browser. `scene.bin` and the pictures are adapted from CC BY 4.0 models; the authors are named in [its credits](yup3d/credits.html).

## Yup in the gym, a film one can turn (`yupdance/`)

A separate page, `/alfred-chess-demo/yupdance/`: the browser draws Yup's gym dance (WebGL 2, no libraries) in a loop of 40 beats. The camera flies as in the film until a finger takes it; the buttons show his fur, his skin or his skeleton. The sound is a plain beat made by the page itself, the song of the film is not included. No remote requests, nothing is saved. `scene.bin` and the pictures are adapted from CC BY 4.0 models; the authors are named in [its credits](yupdance/credits.html). For tests, `?fps=1` shows the frames per second.

## Development and verification

Serve this directory from an HTTP server bound to `127.0.0.1`, or use HTTPS. Opening `index.html` as a local `file:` URL is insufficient for module, Worker and Web Locks behavior. Keep the Pages project prefix `/alfred-chess-demo/` when verifying a release. No package installation is needed for the site.

The publication workflow verifies an exact set of files and SHA-256 hashes, then stages only the public static payload. Source-only documentation and acceptance scripts are excluded from the Pages artifact. Preparing a review branch does not publish it; release authorization and actual Pages results are recorded separately.

## Optional conversational coach

[Connection design](https://github.com/Dmitry-dev-pet/alfred-chess-demo/blob/main/docs/COACH_CONNECTION.md) describes a proposed authenticated service and official model access options. It is a design document, not a running GPT connection. The current game makes no language-model requests and needs no model credentials.

The bundled Stockfish.js assets are unmodified upstream GPLv3 binaries. Corresponding source: [exact upstream source archive](https://github.com/nmrugg/stockfish.js/archive/9cb3e5066d48f1a35d792afeda36eff37ae60570.tar.gz); [build instructions and script](https://github.com/nmrugg/stockfish.js/tree/9cb3e5066d48f1a35d792afeda36eff37ae60570); [Lite network](https://tests.stockfishchess.org/nns?network_name=nn-61e7af4bb97d.nnue). These public source locations accompany the binaries; [GPLv3 text](licenses/stockfish-19-lite/Copying.txt).

Esca 0.4.0 is MIT, [source](https://github.com/AnglerfishChess/esca/tree/5c801e7fa716a4a8691a51f4adcd33d9c362b93d). [WASM adapter](source/esca-wrapper/) and license notices are included. Third-party works retain their own licenses; publication of the Alfred demo does not grant a license to unrelated Alfred software.

The Esca module is stored losslessly as `engine/esca.wasm.gz`. Its uncompressed SHA-256 is `de98c96c1ef24fcdfa64fb497f9ddcf1be9060240cc3a82adf5a512b575a382f`.
