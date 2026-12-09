// Being in a scene with other learners: one connection to the game server (Nakama, shared with
// survivors; apps/survivors/nakama/modules/lingo.lua and lingo_room.lua), into a room of the
// scene. Sign-in stays with Logto: the server only takes a learner with a Logto token that Logto
// itself says is theirs. Nothing here is needed to play: if the server can't be reached, the
// scene goes on alone and tries again now and then.

import { Client, Session, type Socket } from '@heroiclabs/nakama-js';
import { serverToken } from '../auth';

/** How another learner looks; what lingo_room.lua passes on (and cleans). */
export interface Look {
  name?: string;
  avatar: string;
  outfit: 'traveller' | 'gown';
  /** A scene's thing in the arms or on the wrist ("baby", "car-seat", "bracelet"). */
  held?: string;
  wrist?: string;
  perched: boolean;
  curled: boolean;
  talking: boolean;
}

export interface Move {
  x: number;
  y: number;
  z: number;
  /** Facing, radians (as Player.facing). */
  f: number;
  /** 1 while walking. */
  m: 0 | 1;
}

export interface RoomEvents {
  /** Joined (again): everyone already there. Whoever was shown before is gone. */
  onRoom(players: Map<string, { look: Look; pos?: Move }>): void;
  onMove(id: string, move: Move): void;
  onLook(id: string, look: Look): void;
  onLeft(id: string): void;
  /** Lost the room (it'll try again); nobody else is shown meanwhile. */
  onLost(): void;
}

const SERVER_KEY = 'survivors-lab115';
// The local server of tools/multiplayer (docker compose) while developing.
const SERVER = import.meta.env.DEV
  ? { host: '127.0.0.1', port: '7350', ssl: false }
  : { host: 'nakama.lab115.com', port: '443', ssl: true };
const SESSION_KEY = 'lingo.nakama-session';

const OP_MOVE = 1;
const OP_LOOK = 2;
const OP_ROOM = 10;
const OP_MOVES = 11;
const OP_LOOK_OUT = 12;
const OP_LEFT = 13;

// Waits between tries after losing the server: quick at first, then every half a minute.
const RETRY_MS = [1000, 2000, 5000, 10000, 30000];
// A tab out of sight this long leaves the room (it can't move anyway); back in view, it comes back.
const HIDDEN_LEAVE_MS = 20000;

let client: Client | null = null;

function serverClient(): Client {
  // Sessions are made again from a Logto token instead of refreshed: no refresh token kept.
  client ??= new Client(SERVER_KEY, SERVER.host, SERVER.port, SERVER.ssl, 7000, false);
  return client;
}

/**
 * A server session for this learner: the one this tab (or another page of this visit) already has,
 * while it lasts, else a new one for a fresh Logto token.
 */
export async function serverSession(learnerId: string): Promise<Session> {
  try {
    const kept = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as { learner: string; token: string } | null;
    if (kept?.learner === learnerId) {
      const session = Session.restore(kept.token, '');
      // A minute's margin, so it doesn't run out mid-join.
      if (!session.isexpired(Date.now() / 1000 + 60)) return session;
    }
  } catch {
    // Storage blocked or unreadable: just make a new one.
  }
  const session = await serverClient().authenticateCustom(`logto_${learnerId}`, true, undefined, { logto_token: await serverToken() });
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ learner: learnerId, token: session.token }));
  } catch {
    // Not kept: the next page signs in again.
  }
  return session;
}

/** How many learners are in each scene ("en/village") now; empty if the server can't say. */
export async function onlineCounts(learnerId: string): Promise<Record<string, number>> {
  const session = await serverSession(learnerId);
  const response = await serverClient().rpc(session, 'lingo_online', {});
  return ((response.payload as { counts?: Record<string, number> } | undefined)?.counts ?? {}) as Record<string, number>;
}

function decode(data: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    return null;
  }
}

/** This learner's place in a scene's room: kept up (reconnecting) until close(). */
export class Room {
  private socket: Socket | null = null;
  private matchId: string | null = null;
  private closed = false;
  private tries = 0;
  private retryTimer = 0;
  private hiddenTimer = 0;
  /** What was last sent, to send it again after reconnecting. */
  private look: Look | null = null;
  private lastMove: Move | null = null;
  /** This learner's id on the server: the room passes on our own moves and look too. */
  private ownId: string | undefined;

  constructor(
    private readonly learnerId: string,
    private readonly scene: string,
    private readonly events: RoomEvents,
  ) {
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('pageshow', this.onPageShow);
    void this.connect();
  }

  get connected(): boolean {
    return this.matchId !== null;
  }

  sendLook(look: Look): void {
    this.look = look;
    this.send(OP_LOOK, look);
  }

  sendMove(move: Move): void {
    this.lastMove = move;
    this.send(OP_MOVE, move);
  }

  close(): void {
    this.closed = true;
    window.clearTimeout(this.retryTimer);
    window.clearTimeout(this.hiddenTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('pageshow', this.onPageShow);
    this.drop();
  }

  private send(op: number, body: unknown): void {
    if (!this.socket || !this.matchId) return;
    // A message lost on a dying connection doesn't matter: the reconnect sends the latest again.
    this.socket.sendMatchState(this.matchId, op, JSON.stringify(body)).catch(() => undefined);
  }

  private async connect(): Promise<void> {
    if (this.closed || this.socket || document.hidden) return;
    const socket = serverClient().createSocket(SERVER.ssl, false);
    this.socket = socket;
    try {
      const session = await serverSession(this.learnerId);
      this.ownId = session.user_id;
      socket.ondisconnect = () => this.lost();
      socket.onmatchdata = (data) => this.receive(data.op_code, decode(data.data));
      await socket.connect(session, false);
      // A room can fill up between being picked and being joined: then ask for another.
      for (let attempt = 0; ; attempt++) {
        const response = await serverClient().rpc(session, 'lingo_join', { scene: this.scene });
        const matchId = (response.payload as { match_id?: string } | undefined)?.match_id;
        if (!matchId) throw new Error('No room');
        try {
          await socket.joinMatch(matchId);
          this.matchId = matchId;
          break;
        } catch (error) {
          if (attempt >= 2) throw error;
        }
      }
      if (this.closed || this.socket !== socket) return;
      this.tries = 0;
      if (this.look) this.sendLook(this.look);
      if (this.lastMove) this.sendMove(this.lastMove);
    } catch (error) {
      // A session refused (expired, or the server restarted with new keys): sign in afresh next time.
      if (error instanceof Response && error.status === 401) sessionStorage.removeItem(SESSION_KEY);
      if (this.socket === socket) this.lost();
    }
  }

  private receive(op: number, body: unknown): void {
    if (!body || typeof body !== 'object') return;
    const message = body as Record<string, unknown>;
    if (op === OP_ROOM) {
      const players = new Map<string, { look: Look; pos?: Move }>();
      for (const [id, player] of Object.entries((message.players ?? {}) as Record<string, { look: Look; pos?: Move }>)) {
        if (id !== this.ownId) players.set(id, player);
      }
      this.events.onRoom(players);
    } else if (op === OP_MOVES) {
      for (const move of (message.moves ?? []) as (Move & { id: string })[]) {
        if (move.id !== this.ownId) this.events.onMove(move.id, move);
      }
    } else if (op === OP_LOOK_OUT) {
      if (message.id !== this.ownId) this.events.onLook(message.id as string, message.look as Look);
    } else if (op === OP_LEFT) {
      this.events.onLeft(message.id as string);
    }
  }

  private drop(): void {
    const socket = this.socket;
    this.socket = null;
    this.matchId = null;
    if (socket) {
      socket.ondisconnect = () => undefined;
      socket.disconnect(false);
    }
  }

  private lost(): void {
    this.drop();
    this.events.onLost();
    if (this.closed || document.hidden) return;
    window.clearTimeout(this.retryTimer);
    const wait = RETRY_MS[Math.min(this.tries, RETRY_MS.length - 1)];
    this.tries++;
    this.retryTimer = window.setTimeout(() => void this.connect(), wait);
  }

  // Leaving the page: out of the room at once. Chrome can keep a page that was left (for the back
  // button) frozen with its connection open, and the others would see this learner stand there
  // until the server gave up on it (about 20 seconds).
  private onPageHide = (): void => {
    window.clearTimeout(this.retryTimer);
    window.clearTimeout(this.hiddenTimer);
    this.drop();
    this.events.onLost();
  };

  /** Back to a page kept that way: into the room again. */
  private onPageShow = (event: PageTransitionEvent): void => {
    if (!event.persisted || this.closed) return;
    this.tries = 0;
    void this.connect();
  };

  private onVisibility = (): void => {
    window.clearTimeout(this.hiddenTimer);
    if (document.hidden) {
      this.hiddenTimer = window.setTimeout(() => {
        this.drop();
        this.events.onLost();
      }, HIDDEN_LEAVE_MS);
    } else if (!this.socket) {
      window.clearTimeout(this.retryTimer);
      this.tries = 0;
      void this.connect();
    }
  };
}
