/**
 * VideoExporter, records the canvas + audio as a downloadable .webm file.
 * Uses MediaRecorder API with canvas.captureStream() and AudioContext media stream.
 */
export class VideoExporter {
  constructor(canvas, audioEngine) {
    this._canvas = canvas;
    this._audioEngine = audioEngine;
    this._recorder = null;
    this._chunks = [];
    this.isRecording = false;
    this._onStop = null;
    this._closeTimer = null;
  }

  startRecording() {
    if (this.isRecording) return;

    // Video stream from canvas
    const videoStream = this._canvas.captureStream(30);

    // Audio stream from AudioContext
    const audioDest = this._audioEngine.getMediaStreamDestination();

    // Combine video + audio tracks
    const combinedStream = new MediaStream([
      ...videoStream.getTracks(),
      ...audioDest.stream.getTracks(),
    ]);

    const mimeType = this._getSupportedMimeType();
    const options = {
      mimeType,
      videoBitsPerSecond: 8000000,
      audioBitsPerSecond: 256000,
    };

    this._recorder = new MediaRecorder(combinedStream, options);
    this._chunks = [];

    this._recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this._chunks.push(e.data);
    };

    this._recorder.onstop = () => {
      const blob = new Blob(this._chunks, { type: this._recorder.mimeType });
      this._downloadBlob(blob);
      this.isRecording = false;
      if (this._onStop) this._onStop();
    };

    this._recorder.start(1000);
    this.isRecording = true;
    console.log('[VideoExporter] Recording started');
  }

  stopRecording() {
    clearTimeout(this._closeTimer);
    this._closeTimer = null;
    if (this._recorder && this.isRecording && this._recorder.state !== 'inactive') {
      this._recorder.stop();
      console.log('[VideoExporter] Recording stopped');
    }
  }

  /**
   * Chiusura della modalità. Al finale dell'opera la registrazione continua
   * fino a dissolvenza conclusa (8 s, più un secondo di nero), altrimenti si
   * ferma subito.
   */
  close(withFinalFade) {
    if (!this.isRecording) return;
    if (!withFinalFade) this.stopRecording();
    else if (!this._closeTimer) this._closeTimer = setTimeout(() => this.stopRecording(), 9000);
  }

  onStop(fn) {
    this._onStop = fn;
  }

  _getSupportedMimeType() {
    const types = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
    return 'video/webm';
  }

  _downloadBlob(blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `terra-viva-${new Date().toISOString().slice(0, 10)}.webm`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}
