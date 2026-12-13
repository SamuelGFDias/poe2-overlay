// Transcrição de voz local, no PC do jogador, com Whisper (transformers.js + ONNX Runtime).
// O áudio nunca sai do PC. Na primeira vez baixa o modelo do Hugging Face e guarda numa pasta local.
'use strict';

const DEFAULT_MODEL = 'onnx-community/whisper-small';

class Transcriber {
  constructor({ cacheDir, model = DEFAULT_MODEL, onProgress } = {}) {
    this.cacheDir = cacheDir;
    this.model = model;
    this.onProgress = onProgress || (() => {});
    this.pipe = null;
    this.loading = null;
  }

  /** Carrega o modelo uma vez; chamadas seguidas reutilizam o mesmo carregamento. */
  load() {
    if (this.pipe) return Promise.resolve(this.pipe);
    if (!this.loading) {
      this.loading = (async () => {
        const { pipeline, env } = await import('@huggingface/transformers');
        if (this.cacheDir) env.cacheDir = this.cacheDir;
        const files = {};
        this.pipe = await pipeline('automatic-speech-recognition', this.model, {
          dtype: 'q8',
          device: 'cpu',
          progress_callback: (p) => {
            if (p.status !== 'progress' || !p.total) return;
            files[p.file] = { loaded: p.loaded, total: p.total };
            const all = Object.values(files);
            const loaded = all.reduce((s, f) => s + f.loaded, 0);
            const total = all.reduce((s, f) => s + f.total, 0);
            this.onProgress({ loaded, total });
          },
        });
        return this.pipe;
      })().catch((e) => {
        this.loading = null;
        throw e;
      });
    }
    return this.loading;
  }

  /** samples: Float32Array mono a 16 kHz. Devolve o texto. */
  async transcribe(samples) {
    if (!(samples instanceof Float32Array)) samples = Float32Array.from(samples || []);
    if (samples.length < 16000 * 0.3) return ''; // menos de 0,3 s: nada a transcrever
    const pipe = await this.load();
    const out = await pipe(samples, {
      language: 'portuguese',
      task: 'transcribe',
      chunk_length_s: samples.length > 16000 * 30 ? 30 : 0,
      stride_length_s: samples.length > 16000 * 30 ? 5 : undefined,
    });
    return String(out.text || '').trim();
  }
}

module.exports = { Transcriber, DEFAULT_MODEL };
