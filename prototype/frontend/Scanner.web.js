import React, { useEffect, useRef } from 'react';
import jsQR from 'jsqr';

export default function Scanner({ onScan, onError }) {
  const video = useRef(null);
  const callbacks = useRef({ onScan, onError });
  callbacks.current = { onScan, onError };
  useEffect(() => {
    let active = true;
    let stream;
    let timer;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const element = video.current;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera scanning needs HTTPS or localhost.');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (!active) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      element.srcObject = stream;
      await element.play();
      timer = setInterval(() => {
        if (!active || element.readyState < 2 || !element.videoWidth) return;
        canvas.width = Math.min(720, element.videoWidth);
        canvas.height = Math.round(element.videoHeight * canvas.width / element.videoWidth);
        context.drawImage(element, 0, 0, canvas.width, canvas.height);
        const data = context.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(data.data, data.width, data.height);
        if (found?.data) {
          clearInterval(timer);
          callbacks.current.onScan(found.data);
        }
      }, 180);
    }
    start().catch(error => { if (active) callbacks.current.onError(error.message); });
    return () => {
      active = false;
      clearInterval(timer);
      stream?.getTracks().forEach(track => track.stop());
    };
  }, []);
  return <video ref={video} muted playsInline aria-label="Camera preview" style={{
    display: 'block', width: '100%', height: 210, objectFit: 'cover', background: '#19382c', borderRadius: 10
  }} />;
}
