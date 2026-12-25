// Phones freeze a hidden page after a minute or two unless it is a media player, and music
// made with Web Audio alone does not count as one. So a silent recording is looped beside it
// in a real media element. The phone then keeps the page running, shows it on the lock screen,
// and pauses it for a phone call or when the headphones are pulled out. The Android app needs it
// too: its web view stops a silent page after five minutes, as in a long Pomodoro break.
const RATE = 8000, SECONDS = 20; // browsers treat sounds shorter than 5 s as mere effects

function silence() {
  const bytes = RATE * SECONDS * 2, view = new DataView(new ArrayBuffer(44 + bytes));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); view.setUint32(4, 36 + bytes, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); // PCM, mono
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, bytes, true);
  return new Blob([view], { type: "audio/wav" });
}

let url: string | undefined;

export class Keeper {
  #element = new Audio((url ??= URL.createObjectURL(silence())));

  // Called when the phone itself, not this site, pauses or resumes playback.
  constructor(onpause: () => void, onplay: () => void) {
    const element = this.#element;
    element.loop = true;
    // The events arrive late, so ask how things stand now.
    element.onpause = () => { if (element.paused) onpause(); };
    element.onplay = () => { if (!element.paused) onplay(); };
  }

  // Must follow a tap or key press. If the browser refuses, the music still plays.
  play() { this.#element.play().catch(() => {}); }
  pause() { this.#element.pause(); }

  close() {
    const element = this.#element;
    element.onpause = element.onplay = null;
    element.pause();
    element.removeAttribute("src");
    element.load(); // lets go of the lock screen
  }
}
