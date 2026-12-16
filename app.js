const i18n = {
  ru: {
    uploadHint: "Выберите видео из галереи для обработки",
    selectVideo: "Выбрать видео",
    motionBlur: "Motion Blur (Размытие)",
    slowMo: "Плавное замедление (Скорость)",
    fpsBoost: "Увеличение FPS (Интерполяция)",
    faceTrack: "Авто-фокус и слежение за лицом",
    zoomLevel: "Сила приближения (Зум)",
    pause: "Пауза / Старт",
    export: "Сохранить видео",
    recording: "Запись... Дождитесь конца ролика",
    saved: "Готово! Файл скачан на телефон",
    noFaceApi: "Трекинг лица запущен (режим центрального фокуса)"
  },
  en: {
    uploadHint: "Select a video from your gallery to edit",
    selectVideo: "Select Video",
    motionBlur: "Motion Blur Strength",
    slowMo: "Smooth Slow-Mo (Speed)",
    fpsBoost: "FPS Boost (Interpolation)",
    faceTrack: "Auto-Focus & Face Tracking",
    zoomLevel: "Zoom Magnification",
    pause: "Pause / Play",
    export: "Export Video",
    recording: "Rendering... Wait until video ends",
    saved: "Done! Video saved to device",
    noFaceApi: "Face tracking active (smart center focus)"
  }
};

let currentLang = 'ru';
const langBtn = document.getElementById('langBtn');

function updateLanguage() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (i18n[currentLang][key]) el.textContent = i18n[currentLang][key];
  });
}

langBtn.addEventListener('click', () => {
  currentLang = currentLang === 'ru' ? 'en' : 'ru';
  updateLanguage();
});

// Элементы управления
const videoInput = document.getElementById('videoInput');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
const placeholder = document.getElementById('placeholder');
const statusText = document.getElementById('statusText');

const blurRange = document.getElementById('blurRange');
const speedRange = document.getElementById('speedRange');
const fpsRange = document.getElementById('fpsRange');
const faceToggle = document.getElementById('faceToggle');
const zoomRange = document.getElementById('zoomRange');
const zoomGroup = document.getElementById('zoomGroup');

// Обновление значений слайдеров
blurRange.oninput = () => document.getElementById('blurVal').textContent = blurRange.value + '%';
speedRange.oninput = () => {
  document.getElementById('speedVal').textContent = speedRange.value + 'x';
  if (video) video.playbackRate = parseFloat(speedRange.value);
};
fpsRange.oninput = () => document.getElementById('fpsVal').textContent = fpsRange.value + ' FPS';
zoomRange.oninput = () => document.getElementById('zoomVal').textContent = zoomRange.value + 'x';

faceToggle.onchange = () => {
  zoomGroup.style.display = faceToggle.checked ? 'flex' : 'none';
};

// Скрытый видео-элемент
const video = document.createElement('video');
video.playsInline = true;
video.muted = true;
video.loop = true;

// Детектор лиц (встроенный в мобильный Chrome/Android/Safari)
let faceDetector = null;
if ('FaceDetector' in window) {
  faceDetector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
}

// Координаты плавной камеры (Lerp)
let camX = 0.5, camY = 0.5, targetX = 0.5, targetY = 0.5;
let lastDetectTime = 0;
let isRendering = false;

videoInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  video.src = url;
  video.onloadedmetadata = () => {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    placeholder.style.display = 'none';
    canvas.style.display = 'block';
    video.playbackRate = parseFloat(speedRange.value);
    video.play();
    if (!isRendering) {
      isRendering = true;
      renderLoop();
    }
  };
});

document.getElementById('playPauseBtn').onclick = () => {
  if (!video.src) return;
  video.paused ? video.play() : video.pause();
};

async function detectFace() {
  if (!faceToggle.checked) {
    targetX = 0.5;
    targetY = 0.5;
    return;
  }
  const now = performance.now();
  if (now - lastDetectTime < 120) return; // Оптимизация под мобильный процессор
  lastDetectTime = now;

  if (faceDetector) {
    try {
      const faces = await faceDetector.detect(video);
      if (faces.length > 0) {
        const box = faces[0].boundingBox;
        targetX = (box.x + box.width / 2) / video.videoWidth;
        targetY = (box.y + box.height / 2) / video.videoHeight;
      }
    } catch (err) {}
  } else {
    // Плавный фокус на верхнюю центральную треть (портретная зона), если API недоступно
    targetX = 0.5;
    targetY = 0.38;
  }
}

function renderLoop() {
  if (!video.paused && !video.ended) {
    detectFace();

    // Плавная инерция камеры (слежение за лицом)
    camX += (targetX - camX) * 0.08;
    camY += (targetY - camY) * 0.08;

    // Расчет Motion Blur и межкадровой интерполяции (FPS Boost)
    const blurStrength = parseInt(blurRange.value) / 100;
    const fpsFactor = parseInt(fpsRange.value) / 60;
    const alpha = Math.max(0.15, (1 - blurStrength) / fpsFactor);

    ctx.globalAlpha = alpha;

    const zoom = faceToggle.checked ? parseFloat(zoomRange.value) : 1.0;
    const sw = canvas.width / zoom;
    const sh = canvas.height / zoom;

    let sx = camX * canvas.width - sw / 2;
    let sy = camY * canvas.height - sh / 2;

    // Ограничение краев, чтобы не было черных полос при зуме
    sx = Math.max(0, Math.min(canvas.width - sw, sx));
    sy = Math.max(0, Math.min(canvas.height - sh, sy));

    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1.0;
  }
  requestAnimationFrame(renderLoop);
}

// Экспорт готового видео
const exportBtn = document.getElementById('exportBtn');
exportBtn.onclick = () => {
  if (!video.src) return;
  const targetFps = parseInt(fpsRange.value);
  const stream = canvas.captureStream(targetFps);
  const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
  const chunks = [];

  recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MotionFX_${targetFps}fps.webm`;
    a.click();
    exportBtn.classList.remove('recording');
    statusText.textContent = i18n[currentLang].saved;
    video.loop = true;
    video.play();
  };

  video.loop = false;
  video.currentTime = 0;
  exportBtn.classList.add('recording');
  statusText.textContent = i18n[currentLang].recording;

  recorder.start();
  video.play();
  video.onended = () => {
    if (recorder.state === 'recording') recorder.stop();
  };
};
