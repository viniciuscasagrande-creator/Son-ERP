import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';

/** Lê QR pela câmera (traseira, no celular). Chama `aoLer` com o conteúdo; repetições do mesmo QR em 3 s são ignoradas. */
export function LeitorCamera({ aoLer }: { aoLer: (conteudo: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState('');
  const ultimo = useRef({ texto: '', quando: 0 });
  const callback = useRef(aoLer);
  callback.current = aoLer;

  useEffect(() => {
    let fluxo: MediaStream | null = null;
    let parar = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const quadro = () => {
      if (parar) return;
      const v = video.current;
      if (v && ctx && v.readyState >= 2 && v.videoWidth) {
        // Reduz a imagem: mais rápido e suficiente para um QR de ingresso.
        const escala = Math.min(1, 640 / v.videoWidth);
        canvas.width = Math.round(v.videoWidth * escala);
        canvas.height = Math.round(v.videoHeight * escala);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
        const agora = Date.now();
        if (qr?.data && (qr.data !== ultimo.current.texto || agora - ultimo.current.quando > 3000)) {
          ultimo.current = { texto: qr.data, quando: agora };
          callback.current(qr.data);
        }
      }
      setTimeout(quadro, 150);
    };

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((s) => {
        if (parar) return s.getTracks().forEach((t) => t.stop());
        fluxo = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
        quadro();
      })
      .catch(() => setErro('Não consegui abrir a câmera. Permita o acesso no navegador ou use o leitor/teclado.'));
    if (!navigator.mediaDevices) setErro('Este navegador não dá acesso à câmera (a página precisa estar em https).');

    return () => {
      parar = true;
      fluxo?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  if (erro) return <p className="rounded border border-aviso-borda bg-aviso-fundo px-3 py-2 text-sm text-aviso">{erro}</p>;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded border bg-black">
      <video ref={video} muted playsInline className="h-full w-full object-cover" />
      <div className="pointer-events-none absolute inset-[18%] rounded border-2 border-white/80" />
    </div>
  );
}
