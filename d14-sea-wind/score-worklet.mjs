import { Score } from "./score.mjs";

registerProcessor("d14-sea-score", class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.score = new Score(sampleRate);
    this.port.onmessage = ({ data }) => {
      if (data.cues) for (const c of data.cues) this.score.cue(c);
      if (data.state) this.score.state(data.state);
      if (data.buf) this.score.buf[data.buf] = { data: data.data, sr: data.sr };
      if (data.reset) this.score.reset();
    };
  }
  process(_, [out]) {
    this.score.render(out[0], out[1] ?? out[0], out[0].length);
    return true;
  }
});
