"use client";

import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { sendControl, type Control } from "./wire";

export type PeerState = "connecting" | "connected" | "reconnecting" | "failed";
export type Participant = { clientId: string; userId: string; name: string; joinedAt: number };
export type PeerView = Participant & { state: PeerState; stream: MediaStream | null };

type Signal =
  | { kind: "offer" | "answer"; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { kind: "ice"; from: string; to: string; candidate: RTCIceCandidateInit };

type Peer = {
  info: Participant;
  pc: RTCPeerConnection;
  dc?: RTCDataChannel;
  initiator: boolean;
  state: PeerState;
  stream: MediaStream | null;
  pendingIce: RTCIceCandidateInit[];
  offset: number; // their clock minus ours, ms
  bestRtt: number;
  pings: Map<number, number>;
};

export const MAX_LIVE = 4;

/** STUN by default; a TURN relay can be added through env vars for strict networks. */
export function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  const turn = process.env.NEXT_PUBLIC_TURN_URL;
  if (turn) {
    servers.push({ urls: turn.split(","), username: process.env.NEXT_PUBLIC_TURN_USERNAME, credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL });
  }
  return servers;
}

/**
 * A small WebRTC mesh for the live booth. Supabase Realtime (a private channel
 * only Space members can join) carries presence and signaling; video and the
 * booth's data go peer to peer. One connection per pair, fine up to ~4 people.
 */
export class LiveMesh {
  private channel: RealtimeChannel | null = null;
  private peers = new Map<string, Peer>();
  private roster: Participant[] = [];
  private closed = false;

  constructor(
    private supabase: SupabaseClient,
    private topic: string,
    readonly me: Participant,
    private stream: MediaStream,
    private on: {
      roster: (people: Participant[]) => void;
      peers: (peers: PeerView[]) => void;
      message: (from: string, msg: Control) => void;
      channel: (status: "joining" | "joined" | "error") => void;
    },
  ) {}

  async join() {
    this.on.channel("joining");
    await this.supabase.realtime.setAuth();
    const ch = this.supabase.channel(this.topic, {
      config: { private: true, broadcast: { self: false }, presence: { key: this.me.clientId } },
    });
    this.channel = ch;
    ch.on("presence", { event: "sync" }, () => this.syncRoster())
      .on("broadcast", { event: "signal" }, ({ payload }) => void this.onSignal(payload as Signal))
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await ch.track({ userId: this.me.userId, name: this.me.name, joinedAt: this.me.joinedAt });
          this.on.channel("joined");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          this.on.channel("error");
        }
      });
  }

  leave() {
    this.closed = true;
    this.peers.forEach((p) => p.pc.close());
    this.peers.clear();
    if (this.channel) {
      void this.channel.untrack();
      void this.supabase.removeChannel(this.channel);
    }
  }

  hostId() {
    return this.roster[0]?.clientId ?? this.me.clientId;
  }
  people() {
    return this.roster;
  }

  send(to: string | "all", msg: Control) {
    this.peers.forEach((p, id) => (to === "all" || to === id) && sendControl(p.dc, msg));
  }
  channelTo(id: string) {
    return this.peers.get(id)?.dc;
  }
  /** Convert a time on `peerId`'s clock to ours. */
  toLocal(peerId: string, t: number) {
    if (peerId === this.me.clientId) return t;
    return t - (this.peers.get(peerId)?.offset ?? 0);
  }

  // ---------- presence ----------
  private syncRoster() {
    if (!this.channel || this.closed) return;
    const state = this.channel.presenceState<{ userId: string; name: string; joinedAt: number }>();
    const people: Participant[] = Object.entries(state).map(([clientId, metas]) => ({ clientId, ...metas[0] }));
    people.sort((a, b) => a.joinedAt - b.joinedAt || a.clientId.localeCompare(b.clientId));
    this.roster = people;
    this.on.roster(people);
    const admitted = people.slice(0, MAX_LIVE);
    if (!admitted.some((p) => p.clientId === this.me.clientId)) return; // booth is full for us
    const others = admitted.filter((p) => p.clientId !== this.me.clientId);
    for (const p of others) if (!this.peers.has(p.clientId)) this.createPeer(p, this.me.clientId < p.clientId);
    for (const id of [...this.peers.keys()]) {
      if (!others.some((p) => p.clientId === id)) {
        this.peers.get(id)!.pc.close();
        this.peers.delete(id);
      }
    }
    this.emitPeers();
  }

  private emitPeers() {
    this.on.peers([...this.peers.values()].map((p) => ({ ...p.info, state: p.state, stream: p.stream })));
  }

  // ---------- peers ----------
  private createPeer(info: Participant, initiator: boolean) {
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    const peer: Peer = { info, pc, initiator, state: "connecting", stream: null, pendingIce: [], offset: 0, bestRtt: Infinity, pings: new Map() };
    this.peers.set(info.clientId, peer);
    this.stream.getTracks().forEach((t) => pc.addTrack(t, this.stream));

    pc.ontrack = (e) => {
      peer.stream = e.streams[0] ?? new MediaStream([e.track]);
      this.emitPeers();
    };
    pc.onicecandidate = (e) => {
      if (e.candidate) this.signal({ kind: "ice", from: this.me.clientId, to: info.clientId, candidate: e.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      peer.state = s === "connected" ? "connected" : s === "failed" ? "failed" : s === "disconnected" ? "reconnecting" : peer.state;
      if (s === "failed" && peer.initiator && !this.closed) {
        peer.state = "reconnecting";
        pc.restartIce();
      }
      this.emitPeers();
    };
    if (initiator) {
      pc.onnegotiationneeded = async () => {
        try {
          await pc.setLocalDescription(await pc.createOffer());
          this.signal({ kind: "offer", from: this.me.clientId, to: info.clientId, sdp: pc.localDescription!.toJSON() });
        } catch {
          /* closed while negotiating */
        }
      };
      this.setupChannel(peer, pc.createDataChannel("booth", { ordered: true }));
    } else {
      pc.ondatachannel = (e) => this.setupChannel(peer, e.channel);
    }
    return peer;
  }

  private setupChannel(peer: Peer, dc: RTCDataChannel) {
    peer.dc = dc;
    dc.onopen = () => {
      // Estimate the clock difference so countdowns line up (best of several pings).
      for (let i = 0; i < 6; i++)
        setTimeout(() => {
          const id = Math.random();
          peer.pings.set(id, Date.now());
          sendControl(dc, { t: "ping", id, at: Date.now() });
        }, i * 150);
    };
    dc.onmessage = (e) => {
      let msg: Control;
      try {
        msg = JSON.parse(e.data as string);
      } catch {
        return;
      }
      if (msg.t === "ping") return sendControl(dc, { t: "pong", id: msg.id, at: msg.at, peerAt: Date.now() });
      if (msg.t === "pong") {
        const t1 = Date.now();
        const rtt = t1 - msg.at;
        if (rtt < peer.bestRtt) {
          peer.bestRtt = rtt;
          peer.offset = msg.peerAt - (msg.at + t1) / 2;
        }
        return;
      }
      this.on.message(peer.info.clientId, msg);
    };
  }

  private signal(s: Signal) {
    void this.channel?.send({ type: "broadcast", event: "signal", payload: s });
  }

  private async onSignal(s: Signal) {
    if (s.to !== this.me.clientId || this.closed) return;
    let peer = this.peers.get(s.from);
    if (!peer) {
      const info = this.roster.find((p) => p.clientId === s.from);
      if (!info) return;
      peer = this.createPeer(info, this.me.clientId < s.from);
    }
    const pc = peer.pc;
    try {
      if (s.kind === "offer") {
        await pc.setRemoteDescription(s.sdp);
        await pc.setLocalDescription(await pc.createAnswer());
        this.signal({ kind: "answer", from: this.me.clientId, to: s.from, sdp: pc.localDescription!.toJSON() });
      } else if (s.kind === "answer") {
        if (pc.signalingState === "have-local-offer") await pc.setRemoteDescription(s.sdp);
      } else if (s.kind === "ice") {
        if (pc.remoteDescription) await pc.addIceCandidate(s.candidate);
        else peer.pendingIce.push(s.candidate);
        return;
      }
      for (const c of peer.pendingIce.splice(0)) await pc.addIceCandidate(c).catch(() => undefined);
    } catch {
      /* a stale offer/answer after a restart; the next negotiation fixes it */
    }
  }
}
