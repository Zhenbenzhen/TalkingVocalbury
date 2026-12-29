import {
  WASI,
  File,
  OpenFile,
  PreopenDirectory,
  ConsoleStdout,
} from "@bjorn3/browser_wasi_shim";
import { gunzipSync } from "fflate";
const bytes = Uint8Array.from(atob(PACK), (x) => x.charCodeAt(0));
const flite = new WebAssembly.Module(gunzipSync(bytes));
self.onmessage = ({ data: { id, word } }) => {
  try {
    const file = new File([]),
      files = [
        new OpenFile(new File([])),
        ConsoleStdout.lineBuffered(() => {}),
        ConsoleStdout.lineBuffered(() => {}),
        new PreopenDirectory(".", [["speech.wav", file]]),
      ];
    const env = new WASI(
      ["flite", "-voice", "slt", "-t", word, "-o", "speech.wav"],
      [],
      files,
      { debug: false },
    );
    if (
      env.start(
        new WebAssembly.Instance(flite, {
          wasi_snapshot_preview1: env.wasiImport,
        }),
      ) ||
      file.data.length < 46
    )
      throw Error();
    const wav = file.data.slice().buffer;
    self.postMessage({ id, wav }, [wav]);
  } catch {
    self.postMessage({ id, error: true });
  }
};
