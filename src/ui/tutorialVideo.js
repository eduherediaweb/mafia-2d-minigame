import { assetUrl } from '../core/assetUrl.js';
import { state } from '../core/state.js';
import { suspendMusic } from '../audio/engine.js';

let watching = false;

export function videoPausesMatch() {
  return watching && !state.net?.isActive();
}

export function initTutorialVideo(releaseAllKeys) {
  const dialog = document.getElementById('tutorial-video');
  const video = dialog.querySelector('video');
  const chapter = document.getElementById('video-chapter');
  const train = document.getElementById('video-train');
  const play = document.getElementById('video-play');
  const error = document.getElementById('video-error');

  function open() {
    releaseAllKeys();
    watching = true;
    suspendMusic(true);
    train.hidden = play.hidden = state.gameStarted;
    document.getElementById('video-status').textContent = state.gameStarted
      ? (videoPausesMatch() ? 'Game paused' : 'Multiplayer continues while you watch')
      : 'English · 2:35';
    error.hidden = true;
    dialog.showModal();
    if (!video.src) video.src = assetUrl('video/how-to-play-en.mp4');
    if (video.error) video.load();
    video.play().catch(() => {}); // Native controls remain available if autoplay is blocked.
  }

  document.getElementById('btn-manual-video').addEventListener('click', open);
  document.getElementById('btn-hud-video').addEventListener('click', open);
  document.getElementById('video-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.addEventListener('close', () => {
    watching = false;
    video.pause();
    suspendMusic(false);
  });
  video.addEventListener('error', () => { error.hidden = false; });
  video.addEventListener('ended', () => {
    if (!train.hidden) train.focus();
  });
  chapter.addEventListener('change', () => {
    video.currentTime = Number(chapter.value);
    video.play().catch(() => {});
  });
  video.addEventListener('timeupdate', () => {
    for (const option of chapter.options) {
      if (Number(option.value) > video.currentTime) break;
      chapter.selectedIndex = option.index;
    }
  });
  train.addEventListener('click', () => {
    dialog.close();
    document.getElementById('btn-manual-tutorial').click();
  });
  play.addEventListener('click', () => {
    dialog.close();
    document.getElementById('btn-manual-play').click();
    document.getElementById('btn-start-game').click();
  });
}
