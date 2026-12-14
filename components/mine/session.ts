import {
  clamp,
  danger,
  claimDrop,
  stock,
  shelf,
  atMirror,
  purchase,
  owned,
  discover,
  firstShift,
  payday,
  looks,
  pursuing,
  gear,
  market,
  sell,
  inShop,
  counter,
  dt,
  idle,
  levels,
  readSave,
  retry,
  scan,
  start,
  tick,
  type Input,
} from '@/lib/mine/simulation';
import { MineAudio } from './sound';

export type Panel =
  | 'title'
  | 'saves'
  | 'mirror'
  | 'map'
  | 'leave'
  | 'lift'
  | 'gear'
  | 'book'
  | 'settings'
  | 'help'
  | 'play'
  | 'paused'
  | 'caught'
  | 'clear';
export const storageKey = 'mw.mine.v1';
export const deadzone = (v = 0) => Math.sign(v) * clamp((Math.abs(v) - 0.16) / 0.84, 0, 1);
type Contact = { kind: string; x: number; y: number; radius: number };
type Device = 'touch' | 'keyboard' | 'pad';
export function padInput(p: Gamepad): Input {
  return {
    forward: -deadzone(p.axes[1]),
    right: deadzone(p.axes[0]),
    jump: p.buttons[0]?.pressed,
    slide: p.buttons[1]?.pressed,
    mine: p.buttons[7]?.pressed,
    use: p.buttons[2]?.pressed,
  };
}
export class Session {
  save = readSave(null);
  g = start(0);
  menu = true;
  panel: Panel = 'title';
  previous: Panel = 'title';
  shiftReceipt?: { practice: boolean; credits: number; xp: number };
  private opener = '';
  restoreFocus = '';
  audio = new MineAudio();
  keys = new Set<string>();
  attack = false;
  lastShelf = -1;
  stick?: Contact;
  xrInput?: Input;
  vrAvailable = false;
  vrPending = false;
  vrPaused = false;
  strike?: Input['strike'];
  vrError = '';
  requestVR?: () => Promise<void>;
  endVR?: () => void;
  scan() {
    const before = this.save.lures;
    scan(this.g, this.save);
    if (before !== this.save.lures) this.persist();
  }
  device: Device = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keyboard';
  get controller() {
    return this.device === 'pad';
  }
  contacts = new Map<number, Contact>();
  touch = { ...idle };
  jumpQueued = false;
  useQueued = false;
  padIndex = -1;
  acceptHeld = false;
  navDirection = 0;
  container?: HTMLElement;
  down = new Set<number>();
  buffer = 0;
  ttl = 0;
  death = 0;
  ready = false;
  persistent = true;
  stats = { fps: 0, p95: 0, calls: 0, triangles: 0, width: 0, height: 0 };
  frames: number[] = [];
  low = false;
  scale = 1;
  warmup = 0;
  motion = matchMedia('(prefers-reduced-motion: reduce)');
  get reduced() {
    return this.save.reduced || this.motion.matches;
  }
  slot = 0;
  slots = ['Game 1', 'Fenn', 'Game 2', 'Game 3', 'Game 4', 'Game 5'];
  private key(i: number) {
    return i === 0 ? storageKey : storageKey + '.' + i;
  }
  readSlot(i: number) {
    try {
      const raw = localStorage.getItem(this.key(i));
      return raw ? readSave(raw) : null;
    } catch {
      return null;
    }
  }
  switchSlot(i: number, reset = false) {
    try {
      const next = reset ? readSave(null) : (this.readSlot(i) ?? readSave(null));
      localStorage.setItem(this.key(i), JSON.stringify(next));
      localStorage.setItem(storageKey + '.active', String(i));
      this.slot = i;
      this.save = next;
      this.audio.mix(next.volume, next.music);
      this.back();
    } catch {
      this.persistent = false;
      this.refresh();
    }
  }
  constructor(public refresh: () => void) {
    try {
      const active = Number(localStorage.getItem(storageKey + '.active'));
      if (this.slots[active]) this.slot = active;
      this.save = readSave(localStorage.getItem(this.key(this.slot)));
    } catch {
      this.persistent = false;
    }
    this.audio.mix(this.save.volume, this.save.music);
  }
  persist() {
    try {
      localStorage.setItem(this.key(this.slot), JSON.stringify(this.save));
    } catch {
      this.persistent = false;
    }
    this.audio.mix(this.save.volume, this.save.music);
    this.refresh();
  }
  switchTo(device: Device) {
    if (device === this.device) return;
    this.reset();
    this.device = device;
    this.refresh();
  }
  reset() {
    this.strike = undefined;
    this.keys.clear();
    this.attack = false;
    this.contacts.clear();
    this.stick = undefined;
    this.touch = { ...idle };
    this.jumpQueued = this.useQueued = false;
    this.buffer = 0;
  }
  open(panel: Panel) {
    if (['mirror', 'saves', 'gear', 'book', 'settings', 'help', 'map', 'leave'].includes(panel)) {
      this.previous = this.panel;
      const active = document.activeElement;
      this.opener = active?.getAttribute('aria-label') || active?.textContent || '';
    }
    this.reset();
    this.panel = panel;
    if (panel === 'play' || panel === 'title') this.shiftReceipt = undefined;
    if (panel !== 'play') this.endVR?.();
    if (panel !== 'play' && document.pointerLockElement === this.container) document.exitPointerLock();
    if (panel !== 'play')
      this.audio.score(this.menu || panel === 'title' || panel === 'lift' ? 'lift' : 'quiet', 0);
    this.acceptHeld = this.down.has(0);
    if (panel === 'title' || panel === 'lift') {
      if (!this.menu) {
        this.g = start(0);
        this.ready = false;
      }
      this.menu = true;
    }
    this.refresh();
  }
  back() {
    if (this.panel === 'play') {
      if (this.g.phase !== 'caught') this.open('paused');
    } else if (this.panel === 'paused') this.open('play');
    else if (this.panel === 'lift') {
      this.restoreFocus = 'Play';
      this.open('title');
    } else if (this.panel !== 'title' && this.panel !== 'caught' && this.panel !== 'clear') {
      this.restoreFocus = this.opener;
      this.open(this.previous);
    }
  }
  play() {
    this.audio.open();
    this.g = firstShift(this.save);
    this.enter();
  }
  skipLesson() {
    if (this.save.firstShift === 'new') {
      this.save.firstShift = 'skipped';
      this.save.magicTip = this.save.wardenTip = false;
      this.persist();
    }
    this.open('lift');
  }
  launch(i: number) {
    const first = !this.save.visited.includes(i);
    if (!discover(this.save, i)) return;
    this.persist();
    this.audio.open();
    this.g = start(i, this.save.sales, Math.random);
    if (first) {
      this.g.ttl = 3.2;
      this.g.msg = looks[i + 1].name + ' unlocked';
    }
    this.enter();
  }
  private enter() {
    this.ready = false;
    this.menu = false;
    this.death = 0;
    this.frames = [];
    this.warmup = 15;
    this.open('play');
  }
  resume() {
    retry(this.g);
    this.death = 0;
    this.open('play');
  }
  equip(i = this.g.tool + 1) {
    this.attack = this.touch.mine = false;
    this.keys.delete('KeyF');
    this.g.tool = i % (this.g.lesson ? 2 : gear.length);
    this.g.swing = 0;
    this.refresh();
  }
  travel() {
    if (this.g.phase !== 'dig') return;
    if (this.g.lesson && !inShop(this.g) && !payday(this.g)) return;
    market(this.g);
    this.reset();
    this.refresh();
  }
  look(x: number, y: number) {
    this.g.yaw += x;
    this.g.pitch = clamp(this.g.pitch + y, -1.26, 1.26);
  }
  attach(el: HTMLElement) {
    this.container = el;
    const unlock = () => {
      this.audio.open();
      this.audio.mix(this.save.volume, this.save.music);
    };
    const key = (e: KeyboardEvent) => {
      if (e.type === 'keydown') {
        if (!e.repeat) unlock();
        this.switchTo('keyboard');
      }
      if (e.code === 'Escape' && e.type === 'keydown' && !e.repeat) {
        e.preventDefault();
        this.back();
        return;
      }
      if (this.panel !== 'play') {
        if (e.type === 'keydown' && e.code === 'Tab' && this.panel !== 'title') {
          const controls = this.container?.querySelectorAll<HTMLElement>(
            '[data-mine-panel] :is(button:enabled,input,a)',
          );
          if (controls?.length) {
            const first = controls[0],
              last = controls[controls.length - 1];
            if (
              document.activeElement === (e.shiftKey ? first : last) ||
              !this.container?.contains(document.activeElement)
            ) {
              e.preventDefault();
              (e.shiftKey ? last : first).focus();
            }
          }
        }
        return;
      }
      if (
        !e.repeat &&
        e.type === 'keydown' &&
        (e.code === 'KeyM' || e.code === 'KeyI') &&
        this.g.phase === 'dig' &&
        !this.g.lesson
      ) {
        this.open('map');
        return;
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code))
        e.preventDefault();
      if (e.type === 'keydown') {
        if (!e.repeat && e.code === 'Space') this.jumpQueued = true;
        if (!e.repeat && e.code === 'KeyE') this.useQueued = true;
        if (!e.repeat) {
          if (e.code === 'KeyK' && this.g.lesson && !e.metaKey && !e.ctrlKey && !e.altKey) {
            e.preventDefault();
            this.skipLesson();
            return;
          }
          if (/^Digit[1-4]$/.test(e.code)) this.equip(Number(e.code.slice(-1)) - 1);
          if (e.code === 'KeyQ') this.equip();
          if (e.code === 'KeyC') this.scan();
          if (e.code === 'KeyR') this.travel();
          if (e.code === 'KeyL' && el.requestPointerLock && !document.pointerLockElement)
            Promise.resolve(el.requestPointerLock()).catch(() => {});
        }
        if (!e.repeat || e.code !== 'KeyF') this.keys.add(e.code);
      } else this.keys.delete(e.code);
    };
    const updateStick = (p: Contact, e: PointerEvent) => {
      const x = e.clientX - p.x,
        y = e.clientY - p.y,
        len = Math.hypot(x, y);
      const gain = deadzone(len / p.radius) / Math.max(1, len);
      this.touch.right = x * gain;
      this.touch.forward = -y * gain;
    };
    const pointer = (e: PointerEvent) => {
      unlock();
      const touch = e.pointerType !== 'mouse';
      this.switchTo(touch ? 'touch' : 'keyboard');
      if (this.panel !== 'play' || !(e.target instanceof Element)) return;
      if (touch && e.isPrimary && this.contacts.size) {
        this.contacts.clear();
        this.stick = undefined;
        this.touch.forward = this.touch.right = 0;
        this.touch.mine = this.touch.jump = false;
      }
      if (document.pointerLockElement === el) {
        this.attack = e.button === 0;
        return;
      }
      const control = e.target.closest<HTMLElement>('[data-control]');
      const kind =
        control?.dataset.control ||
        (e.target instanceof HTMLCanvasElement
          ? touch && e.clientX < innerWidth * 0.5
            ? 'stick'
            : 'look'
          : '');
      // Shop actions replace the HUD. Let the button's click finish the tap
      // before opening a menu so the release cannot activate a second control.
      if (kind === 'alarm' && inShop(this.g)) return;
      if (!kind || Array.from(this.contacts.values()).some((c) => c.kind === kind)) return;
      e.preventDefault();
      const rect = kind === 'stick' ? undefined : control?.getBoundingClientRect();
      const p = {
        kind,
        x: rect ? rect.left + rect.width / 2 : e.clientX,
        y: rect ? rect.top + rect.height / 2 : e.clientY,
        radius: kind === 'stick' ? clamp(Math.min(innerWidth, innerHeight) * 0.11, 38, 58) : 1,
      };
      this.contacts.set(e.pointerId, p);
      el.setPointerCapture(e.pointerId);
      switch (kind) {
        case 'look':
          this.attack = !touch && e.button === 0;
          break;
        case 'stick':
          this.stick = p;
          this.refresh();
          updateStick(p, e);
          break;
        case 'jump':
          this.jumpQueued = true;
          this.touch.jump = true;
          break;
        case 'ride':
          this.touch.slide = !this.touch.slide;
          break;
        case 'mine':
          this.touch.mine = true;
          break;
        case 'tool':
          this.equip();
          break;
        case 'scan':
          if (inShop(this.g) && !this.g.lesson) this.open('mirror');
          else this.scan();
          break;
        case 'market':
          this.travel();
          break;
        case 'alarm':
          this.useQueued = true;
          break;
      }
      if (control) this.refresh();
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) this.attack = false;
      if (document.pointerLockElement === el && this.panel === 'play') {
        this.look(e.movementX * 0.003, e.movementY * 0.003);
        return;
      }
      const p = this.contacts.get(e.pointerId);
      if (!p) return;
      if (p.kind === 'stick') updateStick(p, e);
      if (p.kind === 'look') {
        this.look(
          (e.clientX - p.x) * (e.pointerType === 'touch' ? 0.009 : 0.006),
          (e.clientY - p.y) * 0.004,
        );
        p.x = e.clientX;
        p.y = e.clientY;
      }
    };
    const wheel = (e: WheelEvent) => {
      if (this.panel === 'play') {
        e.preventDefault();
        this.look(e.deltaX * 0.004, e.deltaY * 0.003);
      }
    };
    const up = (e: PointerEvent) => {
      if (document.pointerLockElement === el) this.attack = false;
      const p = this.contacts.get(e.pointerId);
      if (!p) return;
      this.contacts.delete(e.pointerId);
      if (p.kind === 'look') this.attack = false;
      if (p.kind === 'stick') {
        this.stick = undefined;
        this.touch.forward = this.touch.right = 0;
        this.refresh();
      }
      if (p.kind === 'jump') this.touch.jump = false;
      if (p.kind === 'mine') this.touch.mine = false;
      if (e.type === 'pointercancel') this.touch.slide = false;
    };
    const blur = () => {
      if (this.xrInput) {
        this.reset();
        return;
      }
      if (this.panel === 'play' && this.g.phase !== 'caught') this.open('paused');
      this.reset();
      this.audio.score('quiet', 0);
    };
    const hide = () => {
      if (document.hidden) blur();
    };
    const context = (e: Event) => {
      if (this.panel === 'play') e.preventDefault();
    };
    const ac = new AbortController(),
      opt = { signal: ac.signal };
    window.addEventListener('keydown', key, opt);
    window.addEventListener('keyup', key, opt);
    window.addEventListener('blur', blur, opt);
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (!document.pointerLockElement && this.panel === 'play') this.back();
      },
      opt,
    );
    document.addEventListener('visibilitychange', hide, opt);
    el.addEventListener('pointerdown', pointer, opt);
    el.addEventListener('contextmenu', context, opt);
    el.addEventListener('wheel', wheel, { ...opt, passive: false });
    el.addEventListener('pointermove', move, opt);
    // Releases can land outside the canvas, especially after an iOS interruption.
    window.addEventListener('pointerup', up, { ...opt, capture: true });
    window.addEventListener('pointercancel', up, { ...opt, capture: true });
    window.addEventListener(
      'mouseup',
      () => {
        this.attack = false;
      },
      opt,
    );
    const finishTouches = (e: TouchEvent) => {
      if (e.touches.length || this.device !== 'touch') return;
      this.contacts.clear();
      this.stick = undefined;
      this.touch.mine = this.touch.jump = false;
      this.touch.right = this.touch.forward = 0;
      this.refresh();
    };
    window.addEventListener('touchend', finishTouches, opt);
    window.addEventListener('touchcancel', finishTouches, opt);
    window.addEventListener('pagehide', blur, opt);
    el.addEventListener('lostpointercapture', up, opt);
    return () => {
      ac.abort();
      this.audio.close();
    };
  }
  gamepad() {
    const pads = Array.from(navigator.getGamepads?.() || []).filter(
      (p): p is Gamepad => !!p && p.mapping === 'standard',
    );
    const active = pads.find(
      (p) => p.buttons.some((b) => b.pressed) || p.axes.some((a) => Math.abs(a) > 0.22),
    );
    const p = active || pads.find((p) => p.index === this.padIndex);
    if (!p) {
      if (this.controller) {
        this.switchTo(matchMedia('(pointer:coarse)').matches ? 'touch' : 'keyboard');
        if (this.panel === 'play') this.back();
      }
      this.down.clear();
      this.navDirection = 0;
      this.padIndex = -1;
      return;
    }
    if (!active && !this.controller) return;
    if (this.padIndex !== p.index) this.down.clear();
    this.padIndex = p.index;
    this.switchTo('pad');
    const press = (n: number) => p.buttons[n]?.pressed && !this.down.has(n);
    const next = new Set(p.buttons.flatMap((b, i) => (b.pressed ? [i] : [])));
    const nav = Math.abs(p.axes[1]) > 0.58 ? Math.sign(p.axes[1]) : 0;
    const vertical = press(12) ? -1 : press(13) ? 1 : nav !== this.navDirection ? nav : 0;
    this.navDirection = nav;
    const playing = this.panel === 'play';
    if (!playing) {
      const items = Array.from(
        this.container?.querySelectorAll<HTMLElement>('[data-mine-panel] :is(button:enabled,input,a)') ||
          [],
      );
      const focused = items.indexOf(document.activeElement as HTMLElement);
      let j =
        focused === -1
          ? Math.max(
              0,
              items.findIndex((i) => i.matches('button')),
            )
          : focused;
      const range = items[j] instanceof HTMLInputElement;
      if (range && (press(14) || press(15))) {
        const input = items[j] as HTMLInputElement;
        const key = input.name === 'music' ? 'music' : 'volume';
        this.save[key] = clamp(this.save[key] + (press(14) ? -5 : 5), 0, 100);
        this.persist();
      }
      const direction = vertical || (!range ? (press(14) ? -1 : press(15) ? 1 : 0) : 0);
      if (direction || focused === -1) {
        j = (j + direction + items.length) % items.length;
        items[j]?.focus();
      }
      if (press(0) && this.ready) items[j]?.click();
      if (press(1)) this.back();
    }
    if (playing && !this.g.lesson && this.g.phase === 'dig' && press(12)) this.open('map');
    else if (playing && this.g.lesson && press(15)) this.skipLesson();
    else if (press(9)) {
      if (this.panel === 'title' && this.ready) {
        this.play();
      } else this.back();
    }
    if (!playing && next.has(0)) this.acceptHeld = true;
    if (!next.has(0)) this.acceptHeld = false;
    if (playing && press(0) && !this.acceptHeld) this.jumpQueued = true;
    if (playing && press(2)) this.useQueued = true;
    if (playing && press(5)) this.equip();
    if (playing && press(8)) this.scan();
    if (playing && press(3)) this.travel();
    this.down = next;
    return p;
  }
  frame(d: number) {
    const pad = this.xrInput ? undefined : this.gamepad(),
      g = this.g;
    this.audio.tension = this.panel === 'play' ? danger(g) * (this.save.gentle ? 0.35 : 1) : 0;
    this.audio.score(
      this.menu
        ? 'lift'
        : this.panel === 'play' && (g.phase === 'dig' || g.phase === 'chase')
          ? inShop(g)
            ? 'lift'
            : pursuing(g)
              ? 'chase'
              : g.phase
          : 'quiet',
      g.i,
    );
    this.audio.stream(this.panel === 'play' ? g.water : 0);
    this.audio.schedule();
    if (this.panel !== 'play' || this.vrPaused) return;
    if (g.phase === 'caught') {
      this.death += d;
      if (this.death > 0.82) this.open('caught');
      return;
    }
    const held = (code: string) => this.keys.has(code);
    const input = this.xrInput ? { ...this.xrInput } : pad ? padInput(pad) : { ...this.touch };
    input.forward += Number(held('KeyW')) - Number(held('KeyS'));
    input.right += Number(held('KeyD')) - Number(held('KeyA'));
    input.slide ||= held('ShiftLeft') || held('ShiftRight') || !!pad?.buttons[4]?.pressed;
    input.jump = this.jumpQueued || (!this.acceptHeld && input.jump) || held('Space');
    input.use = this.useQueued || !!this.xrInput?.use;
    const at = shelf(g);
    if (at !== this.lastShelf) {
      this.lastShelf = at;
      if (inShop(g)) g.ttl = 0;
    }
    if (input.use && at >= 0 && !g.lesson) {
      const bought = purchase(this.save, at);
      g.msg = bought
        ? stock[at].name + ' purchased'
        : owned(this.save, at)
          ? 'Already equipped'
          : this.save.lures >= 9 && at === 5
            ? 'Lures full'
            : 'Need ' + (stock[at].price - this.save.cash) + ' more credits';
      g.ttl = 2;
      if (bought) {
        this.persist();
        g.sounds.push('sale');
      }
      input.use = this.useQueued = false;
    }
    if (input.use && !g.lesson && atMirror(g) && !this.xrInput) {
      this.open('mirror');
      return;
    }
    if (input.use && counter(g)) {
      if (g.lesson) {
        this.useQueued = false;
        if (sell(g, this.save)) {
          this.audio.play('sale', this.reduced, g.i);
          this.save.wardenTip = this.save.magicTip = true;
          this.persist();
          // Keep the receipt in the lift, so progress never depends on dismissing a second dialog.
          this.shiftReceipt = { practice: g.lesson.practice, credits: g.banked, xp: g.earned };
          this.open('lift');
        } else this.travel();
        return;
      }
      if (sell(g, this.save)) this.persist();
      else if (this.xrInput) {
        g.msg = 'Pack empty';
        g.ttl = 1.5;
      } else {
        this.open('gear');
        return;
      }
      input.use = this.useQueued = false;
    }
    if (this.xrInput) {
      if (this.strike && g.tool < 2) {
        input.mine = true;
        input.strike = this.strike;
      }
    } else input.mine ||= held('KeyF') || this.attack;
    this.look(
      (Number(held('ArrowRight')) - Number(held('ArrowLeft')) + deadzone(pad?.axes[2])) * d * 2.6,
      (Number(held('ArrowDown')) - Number(held('ArrowUp')) + deadzone(pad?.axes[3])) * d * 1.6,
    );
    // Give first-time players time to read the cue and find the next control.
    const escaping = this.save.wardenTip && !!pursuing(g);
    const casting = this.save.magicTip && g.hunter > 0;
    const learning = escaping || casting;
    this.buffer += d * (learning ? 0.5 : 1);
    while (this.buffer >= dt) {
      tick(g, this.save, input);
      if (input.strike) {
        this.strike = input.strike = undefined;
        input.mine = false;
      }
      this.jumpQueued = this.useQueued = false;
      this.buffer -= dt;
    }
    if (g.sounds.includes('gem') && claimDrop(g, this.save)) this.persist();
    if (learning && !g.lesson) {
      const escaped = escaping && !pursuing(g) && !g.sounds.includes('caught');
      const banished = casting && g.sounds.includes('echo') && !g.hunter;
      if (escaped || banished) {
        if (escaped) this.save.wardenTip = false;
        if (banished) this.save.magicTip = false;
        this.persist();
      }
    }
    for (const sound of g.sounds)
      this.audio.play(
        sound,
        this.reduced || this.save.gentle,
        g.i,
        g.nodes[g.mined]?.kind ?? g.tiles[g.chipped]?.kind,
      );
    g.sounds.length = 0;
    if (g.phase === 'clear') {
      this.persist();
      this.open('clear');
    }
    this.ttl -= d;
    if (this.ttl <= 0) {
      this.ttl = 0.08;
      this.refresh();
    }
  }
  sample(delta: number, calls: number, triangles: number, width: number, height: number) {
    if (this.warmup > 0) {
      this.warmup--;
      return;
    }
    this.frames.push(delta * 1000);
    if (this.frames.length < 60) return;
    const fps = 60000 / this.frames.reduce((a, b) => a + b);
    this.stats = {
      fps: Math.round(fps),
      p95: Math.round(this.frames.sort((a, b) => a - b)[56] * 10) / 10,
      calls,
      triangles,
      width,
      height,
    };
    if (this.save.quality === 'Auto' && this.panel === 'play') {
      this.scale = clamp(this.scale + (fps < 53 ? -0.1 : fps > 58 ? 0.04 : 0), 0.64, 1);
      this.low = this.scale < 0.82;
    }
    this.frames = [];
    this.refresh();
  }
  get label() {
    return levels[this.g.i].name;
  }
}
