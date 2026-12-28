import { useEffect, useRef } from 'react';
import { getSocket, emitAck } from '@/lib/socket';
import { API_BASE } from '@/lib/api';
import { useRoomStore } from '@/stores/room';
import { useAuthStore } from '@/stores/auth';
import type { PublicUser } from '@/lib/types';

/**
 * Browser-to-browser voice (WebRTC mesh) signalled over Socket.IO.
 * Rule: whoever arrives later initiates the connection offers, so no glare.
 * Every seated user publishes; every listener subscribes to all publishers.
 */
type PC = RTCPeerConnection;

interface Peer {
  pc: PC;
  stream?: MediaStream;
  audioEl?: HTMLAudioElement;
  analyser?: AnalyserNode;
  src?: MediaStreamAudioSourceNode;
}

class VoiceEngine {
  roomId: string | null = null;
  local: MediaStream | null = null;
  peers = new Map<string, Peer>();
  ctx: AudioContext | null = null;
  publishing = false;
  status: 'idle' | 'requesting' | 'live' | 'listen-only' | 'error' = 'idle';
  private speakingLevel = false;
  private raf = 0;
  private bound = false;
  private publishTimers: number[] = [];
  onError?: (message: string) => void;
  onStatus?: (s: VoiceEngine['status']) => void;
  private iceServers: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

  constructor() {
    this.loop = this.loop.bind(this);
  }

  async configure(roomId: string) {
    this.roomId = roomId;
    try {
      const res = await fetch(`${API_BASE}/voice/token`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${useAuthStore.getState().accessToken}` }, body: JSON.stringify({ roomId }) });
      if (res.ok) {
        const data = await res.json();
        if (data.iceServers) this.iceServers = data.iceServers;
      }
    } catch {
      /* keep defaults */
    }
    this.bind();
    // subscribe to everyone already speaking
    const res = await emitAck<{ peers: Array<{ userId: string }> }>('voice:peers', { roomId }).catch(() => ({ peers: [] }));
    for (const p of res?.peers ?? []) void this.connectTo(p.userId, true);
  }

  private bind() {
    if (this.bound) return;
    this.bound = true;
    const socket = getSocket();
    if (!socket) return;
    socket.on('voice:offer', (p: { from: string; data: RTCSessionDescriptionInit }) => void this.onOffer(p.from, p.data));
    socket.on('voice:answer', (p: { from: string; data: RTCSessionDescriptionInit }) => void this.onAnswer(p.from, p.data));
    socket.on('voice:ice', (p: { from: string; data: RTCIceCandidateInit }) => this.onIce(p.from, p.data));
    socket.on('voice:bye', (p: { from: string }) => this.dropPeer(p.from));
  }

  private makePc(userId: string): PC {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    pc.onicecandidate = (e) => {
      if (e.candidate) getSocket()?.emit('voice:ice', { to: userId, data: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => this.attachRemote(userId, e.streams[0]);
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') {
        // Let ICE restart once before giving up
        if (pc.iceConnectionState === 'failed' && pc.restartIce) {
          pc.restartIce();
          this.sendOffer(userId);
        }
      }
      if (pc.iceConnectionState === 'disconnected') {
        setTimeout(() => {
          if (pc.iceConnectionState === 'disconnected') this.dropPeer(userId, false);
        }, 5000);
      }
    };
    if (this.local) for (const track of this.local.getTracks()) pc.addTrack(track, this.local);
    return pc;
  }

  private async sendOffer(userId: string) {
    const peer = this.peers.get(userId);
    if (!peer) return;
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    getSocket()?.emit('voice:offer', { to: userId, data: offer });
  }

  private async connectTo(userId: string, offer: boolean) {
    if (this.peers.has(userId)) return;
    const pc = this.makePc(userId);
    this.peers.set(userId, { pc });
    if (offer) await this.sendOffer(userId);
  }

  private async onOffer(from: string, data: RTCSessionDescriptionInit) {
    let peer = this.peers.get(from);
    if (!peer) {
      peer = { pc: this.makePc(from) };
      this.peers.set(from, peer);
    }
    try {
      await peer.pc.setRemoteDescription(data);
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      getSocket()?.emit('voice:answer', { to: from, data: answer });
    } catch (e) {
      console.warn('[voice] offer failed', e);
    }
  }

  private async onAnswer(from: string, data: RTCSessionDescriptionInit) {
    try {
      await this.peers.get(from)?.pc.setRemoteDescription(data);
    } catch (e) {
      console.warn('[voice] answer failed', e);
    }
  }

  private onIce(from: string, data: RTCIceCandidateInit) {
    this.peers.get(from)?.pc.addIceCandidate(data).catch(() => {});
  }

  private attachRemote(userId: string, stream: MediaStream) {
    const peer = this.peers.get(userId);
    if (!peer || peer.stream?.id === stream.id) return;
    peer.stream = stream;
    const el = new Audio();
    el.autoplay = true;
    el.srcObject = stream;
    el.style.display = 'none';
    document.body.appendChild(el);
    peer.audioEl = el;
    void el.play().catch(() => {});
    // speaking detection for the remote speaker
    try {
      if (!this.ctx) this.ctx = new AudioContext();
      const src = this.ctx.createMediaStreamSource(stream);
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      peer.analyser = analyser;
      peer.src = src;
    } catch {
      /* analysis optional */
    }
  }

  private dropPeer(userId: string, bye = true) {
    const peer = this.peers.get(userId);
    if (!peer) return;
    peer.pc.close();
    peer.audioEl?.remove();
    try {
      peer.src?.disconnect();
    } catch {
      /* ignore */
    }
    this.peers.delete(userId);
    useRoomStore.getState().setSpeaking(userId, false);
    if (bye) getSocket()?.emit('voice:bye', { to: userId });
  }

  /** Start capturing & publishing the microphone (called when the user takes a seat). */
  async startPublishing() {
    if (this.publishing && this.local) return;
    this.setStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, sampleRate: 48000 } });
      this.local = stream;
      this.publishing = true;
      this.setStatus('live');
      // Offers go to everyone currently in the room (newcomer initiates).
      const listeners = useRoomStore.getState().listeners.map((l) => l.id);
      const me = useAuthStore.getState().user?.id;
      for (const id of listeners) if (id !== me) void this.connectTo(id, true);
      for (const peer of this.peers.values()) {
        for (const track of stream.getTracks()) peer.pc.addTrack(track, stream);
      }
      if (!this.raf) this.raf = requestAnimationFrame(this.loop);
      this.applyMute();
    } catch (e) {
      this.publishing = false;
      this.setStatus('listen-only');
      this.onError?.((e as DOMException)?.name === 'NotAllowedError' ? 'mic_permission' : 'mic_unavailable');
    }
  }

  stopPublishing() {
    this.publishing = false;
    this.local?.getTracks().forEach((t) => t.stop());
    this.local = null;
    // Replace the audio track with silence: renegotiate with no tracks
    for (const [id, peer] of this.peers) {
      const senders = peer.pc.getSenders().filter((s) => s.track?.kind === 'audio');
      for (const s of senders) {
        try {
          peer.pc.removeTrack(s);
        } catch {
          /* ignore */
        }
      }
      void this.sendOffer(id);
    }
    this.setStatus(this.peers.size ? 'listen-only' : 'idle');
  }

  setMuted(muted: boolean) {
    this.applyMute(muted);
  }

  private applyMute(force?: boolean) {
    const muted = force ?? useRoomStore.getState().mySeatMuted;
    this.local?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  }

  leave() {
    for (const id of [...this.peers.keys()]) this.dropPeer(id);
    this.publishing = false;
    this.local?.getTracks().forEach((t) => t.stop());
    this.local = null;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.publishTimers.forEach(clearTimeout);
    this.publishTimers = [];
    this.roomId = null;
    this.setStatus('idle');
    useRoomStore.setState({ speaking: {} });
  }

  /** Keep a listener's subscriptions in sync with who is on mic. */
  syncPublishers(seats: Array<{ user: PublicUser | null }>, meId: string | undefined) {
    const seated = new Set(seats.filter((s) => s.user).map((s) => s.user!.id));
    for (const id of [...this.peers.keys()]) {
      const stillTalking = seated.has(id) || this.publishing; // keep links to listeners while I am publishing
      if (!stillTalking) this.dropPeer(id, false);
    }
  }

  private setStatus(s: VoiceEngine['status']) {
    this.status = s;
    this.onStatus?.(s);
  }

  private loop() {
    this.raf = requestAnimationFrame(this.loop);
    const buf = new Uint8Array(256);
    // local speaking
    if (this.local && !useRoomStore.getState().mySeatMuted) {
      if (!this.ctx) this.ctx = new AudioContext();
      if (!this._localAnalyser && this.local) {
        this._localAnalyser = this.ctx.createAnalyser();
        this._localAnalyser.fftSize = 512;
        this._localSrc = this.ctx.createMediaStreamSource(this.local);
        this._localSrc.connect(this._localAnalyser);
      }
      if (this._localAnalyser) {
        this._localAnalyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += (buf[i] - 128) ** 2;
        const level = Math.sqrt(sum / buf.length) / 64;
        const speaking = level > 0.06;
        if (speaking !== this.speakingLevel) {
          this.speakingLevel = speaking;
          const roomId = this.roomId;
          if (roomId) getSocket()?.emit('room:speaking', { roomId, speaking });
          const meId = useAuthStore.getState().user?.id;
          if (meId) useRoomStore.getState().setSpeaking(meId, speaking);
        }
      }
    } else if (this.speakingLevel) {
      this.speakingLevel = false;
      if (this.roomId) getSocket()?.emit('room:speaking', { roomId: this.roomId, speaking: false });
      const meId = useAuthStore.getState().user?.id;
      if (meId) useRoomStore.getState().setSpeaking(meId, false);
    }
    // remote speaking
    for (const [id, peer] of this.peers) {
      if (!peer.analyser) continue;
      peer.analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += (buf[i] - 128) ** 2;
      const level = Math.sqrt(sum / buf.length) / 64;
      const state = useRoomStore.getState().speaking;
      if (level > 0.06 && !state[id]) useRoomStore.getState().setSpeaking(id, true);
    }
  }

  private _localAnalyser: AnalyserNode | null = null;
  private _localSrc: MediaStreamAudioSourceNode | null = null;
}

export const voice = new VoiceEngine();

/** Glue between the room store and the voice engine. Mounted once in the app frame. */
export function useVoiceEngine() {
  const roomId = useRoomStore((s) => s.roomId);
  const mySeat = useRoomStore((s) => s.mySeat);
  const muted = useRoomStore((s) => s.mySeatMuted);
  const seats = useRoomStore((s) => s.seats);
  const revision = useRoomStore((s) => s.revision);
  const prevSeat = useRef<number | null>(null);

  useEffect(() => {
    if (roomId) void voice.configure(roomId);
    else voice.leave();
    return () => {
      if (!useRoomStore.getState().roomId) voice.leave();
    };
  }, [roomId]);

  useEffect(() => {
    if (mySeat !== null && prevSeat.current === null) void voice.startPublishing();
    if (mySeat === null && prevSeat.current !== null) voice.stopPublishing();
    prevSeat.current = mySeat;
  }, [mySeat]);

  useEffect(() => {
    voice.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    voice.syncPublishers(seats, useAuthStore.getState().user?.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision]);

  useEffect(() => {
    voice.onStatus = (s) => useRoomStore.setState({ voiceStatus: s });
    voice.onError = (m) => useRoomStore.setState({ voiceError: m });
    return () => {
      voice.onStatus = undefined;
      voice.onError = undefined;
    };
  }, []);
}
