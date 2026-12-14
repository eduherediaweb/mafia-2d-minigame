// Input tests: keyboard focus/overlay guards, quick-buy key repeat and HUD toggles.
import { test, assert, assertEqual } from './harness.js';
import { Faction } from '../src/config/enums.js';
import { state } from '../src/core/state.js';
import { isSoundEnabled, setSoundEnabled } from '../src/audio/engine.js';
import {
  initInput,
  formatSoundButtonLabel,
  activateFactionRow,
  handleFactionRowKeyDown,
} from '../src/ui/input.js';

let inputReady = false;
function ensureInput() {
  if (inputReady) return;
  initInput();
  inputReady = true;
}

function withNoAudioContext(fn) {
  const savedAudio = window.AudioContext;
  const savedWebkit = window.webkitAudioContext;
  window.AudioContext = undefined;
  window.webkitAudioContext = undefined;
  try {
    return fn();
  } finally {
    window.AudioContext = savedAudio;
    window.webkitAudioContext = savedWebkit;
  }
}

test('input: SFX toggle keeps a readable speaker label after clicking', () => {
  ensureInput();
  const button = document.getElementById('btn-toggle-sound');
  const savedSound = isSoundEnabled();
  withNoAudioContext(() => {
    try {
      setSoundEnabled(true);
      button.click();
      assertEqual(button.textContent, formatSoundButtonLabel(false));
      assertEqual(button.textContent, '\u{1F50A} SFX: OFF');
      assert(!button.textContent.includes('ðŸ'), 'label must not contain mojibake');

      button.click();
      assertEqual(button.textContent, '\u{1F50A} SFX: ON');
    } finally {
      setSoundEnabled(savedSound);
      button.textContent = formatSoundButtonLabel(savedSound);
    }
  });
});

test('input: gameplay hotkeys ignore text fields and open overlays', () => {
  ensureInput();
  const seedInput = document.getElementById('world-seed-input');
  const savedKeys = [...state.keys];
  state.keys.clear();
  try {
    withNoAudioContext(() => {
      const spaceOnInput = new KeyboardEvent('keydown', {
        key: ' ',
        bubbles: true,
        cancelable: true,
      });
      seedInput.dispatchEvent(spaceOnInput);
      assertEqual(spaceOnInput.defaultPrevented, false, 'space in a text field must stay default');
      assert(!state.keys.has(' '), 'typing in an input must not feed gameplay keys');

      const modal = document.createElement('div');
      modal.id = 'setup-modal';
      document.body.append(modal);
      try {
        const spaceWithModal = new KeyboardEvent('keydown', {
          key: ' ',
          bubbles: true,
          cancelable: true,
        });
        document.body.dispatchEvent(spaceWithModal);
        assertEqual(
          spaceWithModal.defaultPrevented,
          false,
          'open overlays must not swallow Space'
        );
        assert(!state.keys.has(' '), 'open overlays must not feed gameplay keys');
      } finally {
        modal.remove();
      }
    });
  } finally {
    state.keys.clear();
    for (const key of savedKeys) state.keys.add(key);
  }
});

test('input: spectator leaderboard rows activate from the keyboard', () => {
  const savedSpectating = state.isSpectating;
  const row = document.createElement('div');
  row.dataset.faction = Faction.RIVAL_1;
  const child = document.createElement('span');
  row.append(child);
  document.body.append(row);
  try {
    state.isSpectating = true;
    let followed = null;
    let refreshed = 0;
    const actions = {
      toggleFollow: (faction) => {
        followed = faction;
      },
      refreshHUD: () => {
        refreshed++;
      },
    };

    const event = {
      key: 'Enter',
      target: child,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {
        this.propagationStopped = true;
      },
    };
    assertEqual(handleFactionRowKeyDown(event, actions), true);
    assertEqual(followed, Faction.RIVAL_1);
    assertEqual(refreshed, 1);
    assertEqual(event.defaultPrevented, true);
    assertEqual(event.propagationStopped, true);

    followed = null;
    const click = { target: child };
    assertEqual(activateFactionRow(click, actions), true);
    assertEqual(followed, Faction.RIVAL_1);
  } finally {
    state.isSpectating = savedSpectating;
    row.remove();
  }
});

test('input: held Q buys armor once until keyup', () => {
  ensureInput();
  const saved = {
    gameStarted: state.gameStarted,
    isSpectating: state.isSpectating,
    spectatorMode: state.spectatorMode,
    alive: state.player.alive,
    net: state.net,
    keys: [...state.keys],
  };
  const sent = [];
  state.keys.clear();
  try {
    withNoAudioContext(() => {
      state.gameStarted = true;
      state.isSpectating = false;
      state.spectatorMode = false;
      state.player.alive = true;
      state.net = {
        isActive: () => true,
        isGuest: () => true,
        localFaction: Faction.PLAYER,
        sendCommand: (payload) => sent.push(payload),
        flushGuestInput: () => {},
      };

      const pressQ = () =>
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'q', bubbles: true, cancelable: true })
        );
      pressQ();
      pressQ(); // OS key-repeat while Q is held
      assertEqual(sent.filter((cmd) => cmd.cmd === 'BUY_ARMOR').length, 1);

      document.body.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'q', bubbles: true, cancelable: true })
      );
      pressQ();
      assertEqual(sent.filter((cmd) => cmd.cmd === 'BUY_ARMOR').length, 2);
    });
  } finally {
    document.body.dispatchEvent(
      new KeyboardEvent('keyup', { key: 'q', bubbles: true, cancelable: true })
    );
    state.keys.clear();
    state.gameStarted = saved.gameStarted;
    state.isSpectating = saved.isSpectating;
    state.spectatorMode = saved.spectatorMode;
    state.player.alive = saved.alive;
    state.net = saved.net;
    for (const key of saved.keys) state.keys.add(key);
  }
});
