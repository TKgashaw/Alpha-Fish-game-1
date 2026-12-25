import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ETHIOPIAN_PAYMENT_PROVIDERS,
  type EthiopianPaymentId,
  type PlayerPublicProfile,
  type RoomTheme,
  type SeatCapacity,
  type TransactionRecord,
} from '../src/shared/gameCatalog.ts';
import {
  syncPlayerToSupabase,
  syncTransactionToSupabase,
  syncRoomConfigToSupabase,
} from './supabase.ts';

interface StoredUser {
  id: string;
  username: string;
  phoneNumber: string;
  displayName: string;
  passwordHash: string; // scrypt salt:hex
  balanceBirr: number;
  totalDepositedBirr: number;
  totalWithdrawnBirr: number;
  totalWagered: number;
  totalWon: number;
  createdAt: string;
}

interface StoredOperator {
  id: string;
  username: string;
  passwordHash: string;
  active: boolean;
  createdAt: string;
}

interface PersistedData {
  users: Record<string, StoredUser>;
  usernameIndex: Record<string, string>;
  phoneIndex: Record<string, string>;
  transactions: TransactionRecord[];
  roomConfig: {
    holdPercentage: number;
    seatCapacity: SeatCapacity;
    theme: RoomTheme;
    totalWagered: number;
    totalPaidOut: number;
  };
  operatorPasswordHash: string | null;
  operators: Record<string, StoredOperator>;
  superAdminPasswordHash: string | null;
  sessionSecret?: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'arcade-store.json');

const ENV_SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : null;

const DEFAULT_DATA: PersistedData = {
  users: {},
  usernameIndex: {},
  phoneIndex: {},
  transactions: [],
  roomConfig: {
    holdPercentage: 35,
    seatCapacity: 6,
    theme: 'golden_treasure',
    totalWagered: 0,
    totalPaidOut: 0,
  },
  operatorPasswordHash: null,
  operators: {},
  superAdminPasswordHash: null,
};

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  try {
    if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    if (!salt || !expectedHex || expectedHex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(expectedHex)) {
      return false;
    }
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

function safeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SessionPayload {
  sub: string;
  role: 'player' | 'operator' | 'super_admin';
  operatorId?: string;
  exp: number;
}

export class ArcadeStore {
  private data: PersistedData;
  private saveTimer: NodeJS.Timeout | null = null;

  private sessionSecret: string;

  constructor() {
    this.data = this.load();
    const persistedSecret =
      typeof this.data.sessionSecret === 'string' && this.data.sessionSecret.length >= 32
        ? this.data.sessionSecret
        : null;
    if (ENV_SESSION_SECRET) {
      this.sessionSecret = ENV_SESSION_SECRET;
    } else if (persistedSecret) {
      this.sessionSecret = persistedSecret;
    } else {
      this.sessionSecret = crypto.randomBytes(32).toString('hex');
      this.data.sessionSecret = this.sessionSecret;
      this.flushSync();
    }
  }

  private load(): PersistedData {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(DATA_FILE)) {
        return structuredClone(DEFAULT_DATA);
      }
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      return {
        users: parsed.users ?? {},
        usernameIndex: parsed.usernameIndex ?? {},
        phoneIndex: parsed.phoneIndex ?? {},
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        roomConfig: {
          holdPercentage:
            typeof parsed.roomConfig?.holdPercentage === 'number'
              ? Math.min(100, Math.max(20, Math.round(parsed.roomConfig.holdPercentage)))
              : 35,
          seatCapacity: ([4, 6, 8, 10] as const).includes(parsed.roomConfig?.seatCapacity as SeatCapacity)
            ? (parsed.roomConfig!.seatCapacity as SeatCapacity)
            : 6,
          theme: 'golden_treasure',
          totalWagered: typeof parsed.roomConfig?.totalWagered === 'number' ? parsed.roomConfig.totalWagered : 0,
          totalPaidOut: typeof parsed.roomConfig?.totalPaidOut === 'number' ? parsed.roomConfig.totalPaidOut : 0,
        },
        operatorPasswordHash:
          typeof parsed.operatorPasswordHash === 'string' ? parsed.operatorPasswordHash : null,
        operators: parsed.operators ?? {},
        superAdminPasswordHash:
          typeof parsed.superAdminPasswordHash === 'string' ? parsed.superAdminPasswordHash : null,
        sessionSecret:
          typeof parsed.sessionSecret === 'string' ? parsed.sessionSecret : undefined,
      };
    } catch {
      return structuredClone(DEFAULT_DATA);
    }
  }

  private scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.flushSync();
    }, 1000);
  }

  public flushSync() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tempPath = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tempPath, DATA_FILE);
    } catch (err) {
      console.error('Failed to persist store:', err);
    }
  }

  public signToken(payload: Omit<SessionPayload, 'exp'>, ttlMs = 1000 * 60 * 60 * 24): string {
    const full: SessionPayload = {
      ...payload,
      exp: Date.now() + ttlMs,
    };
    const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', this.sessionSecret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  public verifyToken(token: string | undefined | null): SessionPayload | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.sessionSecret)
      .update(encoded)
      .digest('base64url');
    if (!safeStringEqual(sig, expectedSig)) return null;
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
      if (!payload || typeof payload.sub !== 'string' || typeof payload.exp !== 'number') {
        return null;
      }
      if (Date.now() > payload.exp) return null;
      return payload;
    } catch {
      return null;
    }
  }

  public toPublicProfile(user: StoredUser): PlayerPublicProfile {
    return {
      id: user.id,
      username: user.username,
      phoneNumber: user.phoneNumber ?? '',
      displayName: user.displayName,
      balanceBirr: user.balanceBirr ?? 0,
      totalDepositedBirr: user.totalDepositedBirr ?? 0,
      totalWithdrawnBirr: user.totalWithdrawnBirr ?? 0,
      totalWagered: user.totalWagered,
      totalWon: user.totalWon,
      createdAt: user.createdAt,
    };
  }

  private normalizeEthiopianPhone(raw: string): string | null {
    const digits = raw.replace(/[\s\-()]/g, '');
    if (/^\+251[79]\d{8}$/.test(digits)) {
      return `0${digits.slice(4)}`;
    }
    if (/^00251[79]\d{8}$/.test(digits)) {
      return `0${digits.slice(5)}`;
    }
    if (/^251[79]\d{8}$/.test(digits)) {
      return `0${digits.slice(3)}`;
    }
    if (/^0[79]\d{8}$/.test(digits)) {
      return digits;
    }
    return null;
  }

  public registerPlayer(
    phoneRaw: string,
    displayNameRaw: string,
    password: string
  ): { ok: true; user: PlayerPublicProfile; token: string } | { ok: false; error: string } {
    const phoneNumber = this.normalizeEthiopianPhone(phoneRaw);
    if (!phoneNumber) {
      return {
        ok: false,
        error: 'Enter a valid Ethiopian phone number (e.g. 09xxxxxxxx or 07xxxxxxxx).',
      };
    }
    const displayName = displayNameRaw.trim();
    if (displayName.length < 2 || displayName.length > 24) {
      return { ok: false, error: 'Display name must be between 2 and 24 characters.' };
    }
    if (password.length < 6 || password.length > 72) {
      return { ok: false, error: 'Password must be between 6 and 72 characters.' };
    }
    if (this.data.phoneIndex[phoneNumber] || this.data.usernameIndex[phoneNumber]) {
      return { ok: false, error: 'This phone number is already registered.' };
    }

    const id = `plr_${crypto.randomUUID()}`;
    const newUser: StoredUser = {
      id,
      username: phoneNumber,
      phoneNumber,
      displayName,
      passwordHash: hashPassword(password),
      balanceBirr: 0, // Players use only their own deposited Birr funds
      totalDepositedBirr: 0,
      totalWithdrawnBirr: 0,
      totalWagered: 0,
      totalWon: 0,
      createdAt: new Date().toISOString(),
    };
    this.data.users[id] = newUser;
    this.data.phoneIndex[phoneNumber] = id;
    this.data.usernameIndex[phoneNumber] = id;
    this.flushSync();
    void syncPlayerToSupabase(newUser);

    const token = this.signToken({ sub: id, role: 'player' });
    return { ok: true, user: this.toPublicProfile(newUser), token };
  }

  public loginPlayer(
    phoneOrUserRaw: string,
    password: string
  ): { ok: true; user: PlayerPublicProfile; token: string } | { ok: false; error: string } {
    const trimmed = phoneOrUserRaw.trim();
    const normalizedPhone = this.normalizeEthiopianPhone(trimmed);
    const userId =
      (normalizedPhone ? this.data.phoneIndex[normalizedPhone] : undefined) ??
      this.data.usernameIndex[trimmed.toLowerCase()];
    if (!userId) {
      return { ok: false, error: 'Invalid phone number or password.' };
    }
    const user = this.data.users[userId];
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return { ok: false, error: 'Invalid phone number or password.' };
    }
    const token = this.signToken({ sub: user.id, role: 'player' });
    return { ok: true, user: this.toPublicProfile(user), token };
  }

  public getPlayer(userId: string): PlayerPublicProfile | null {
    const user = this.data.users[userId];
    return user ? this.toPublicProfile(user) : null;
  }

  public getPlayerBalance(userId: string): number {
    return this.data.users[userId]?.balanceBirr ?? 0;
  }

  public recordShotWager(userId: string, amountBirr: number): boolean {
    const user = this.data.users[userId];
    if (!user || amountBirr <= 0 || (user.balanceBirr ?? 0) < amountBirr) return false;
    user.balanceBirr -= amountBirr;
    user.totalWagered += amountBirr;
    this.data.roomConfig.totalWagered += amountBirr;
    this.scheduleSave();
    return true;
  }

  public recordWinPayout(userId: string, amountBirr: number) {
    const user = this.data.users[userId];
    if (!user || amountBirr <= 0) return;
    user.balanceBirr = (user.balanceBirr ?? 0) + amountBirr;
    user.totalWon += amountBirr;
    this.data.roomConfig.totalPaidOut += amountBirr;
    this.scheduleSave();
  }

  public processDeposit(
    userId: string,
    amountBirr: number,
    providerId: EthiopianPaymentId,
    transactionIdRaw: string,
    screenshotDataUrlRaw: string
  ):
    | { ok: true; user: PlayerPublicProfile; transaction: TransactionRecord }
    | { ok: false; error: string } {
    const user = this.data.users[userId];
    if (!user) return { ok: false, error: 'Player account not found.' };

    const provider = ETHIOPIAN_PAYMENT_PROVIDERS.find((p) => p.id === providerId);
    if (!provider) {
      return { ok: false, error: 'Please select Telebirr, CBE Birr, or Safaricom.' };
    }

    if (!Number.isFinite(amountBirr) || amountBirr < 10 || amountBirr > 100_000) {
      return { ok: false, error: 'Deposit amount must be between 10 Birr and 100,000 Birr.' };
    }
    const cleanBirr = Math.round(amountBirr);

    const txRef = transactionIdRaw.trim();
    const screenshot = screenshotDataUrlRaw.trim();

    if (!txRef && !screenshot) {
      return {
        ok: false,
        error: 'Please enter the Transaction ID or upload a screenshot of the transfer message.',
      };
    }

    if (txRef) {
      if (!/^[A-Za-z0-9_\-\.]{4,64}$/.test(txRef)) {
        return {
          ok: false,
          error: 'Transaction ID must be 4 to 64 characters (letters, numbers, -, _).',
        };
      }
      const duplicate = this.data.transactions.find(
        (t) =>
          t.type === 'deposit' &&
          t.status !== 'rejected' &&
          t.transactionId?.toLowerCase() === txRef.toLowerCase()
      );
      if (duplicate) {
        return {
          ok: false,
          error: 'This Transaction ID has already been submitted.',
        };
      }
    }

    if (screenshot) {
      if (
        screenshot.length > 2_100_000 ||
        !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(screenshot)
      ) {
        return {
          ok: false,
          error: 'Screenshot must be a valid PNG, JPG, or WebP image under 1.5 MB.',
        };
      }
    }

    const tx: TransactionRecord = {
      id: `tx_${crypto.randomUUID()}`,
      userId,
      playerName: user.displayName,
      type: 'deposit',
      amountBirr: cleanBirr,
      balanceDeltaBirr: cleanBirr,
      method: provider.name,
      accountNumber: provider.accountNumber,
      transactionId: txRef || undefined,
      screenshotDataUrl: screenshot || undefined,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.data.transactions.unshift(tx);
    if (this.data.transactions.length > 500) {
      this.data.transactions.length = 500;
    }
    this.flushSync();
    void syncTransactionToSupabase(tx);
    return { ok: true, user: this.toPublicProfile(user), transaction: tx };
  }

  public reviewDeposit(
    txId: string,
    approve: boolean,
    reviewNote = ''
  ):
    | { ok: true; transaction: TransactionRecord; userId: string }
    | { ok: false; error: string } {
    const tx = this.data.transactions.find((t) => t.id === txId && t.type === 'deposit');
    if (!tx) {
      return { ok: false, error: 'Deposit record not found.' };
    }
    if (tx.status !== 'pending') {
      return { ok: false, error: 'This deposit has already been reviewed.' };
    }
    const user = this.data.users[tx.userId];
    if (!user) {
      return { ok: false, error: 'Player account not found.' };
    }

    if (approve) {
      tx.status = 'completed';
      tx.reviewNote = reviewNote.trim().slice(0, 120) || 'Verified by Operator';
      user.balanceBirr = (user.balanceBirr ?? 0) + tx.amountBirr;
      user.totalDepositedBirr = (user.totalDepositedBirr ?? 0) + tx.amountBirr;
    } else {
      tx.status = 'rejected';
      tx.reviewNote = reviewNote.trim().slice(0, 120) || 'Transfer proof could not be verified';
    }
    this.flushSync();
    void syncTransactionToSupabase(tx);
    void syncPlayerToSupabase(user);
    return { ok: true, transaction: tx, userId: user.id };
  }

  public getOperatorDeposits(): TransactionRecord[] {
    const deposits = this.data.transactions.filter((t) => t.type === 'deposit');
    const pending = deposits.filter((t) => t.status === 'pending');
    const reviewed = deposits.filter((t) => t.status !== 'pending').slice(0, 30);
    return [...pending, ...reviewed];
  }

  public getPendingDepositsCount(): number {
    return this.data.transactions.filter((t) => t.type === 'deposit' && t.status === 'pending')
      .length;
  }

  public processWithdraw(
    userId: string,
    amountBirrRaw: number,
    providerId: EthiopianPaymentId
  ):
    | { ok: true; user: PlayerPublicProfile; transaction: TransactionRecord }
    | { ok: false; error: string } {
    const user = this.data.users[userId];
    if (!user) return { ok: false, error: 'Player account not found.' };

    const provider = ETHIOPIAN_PAYMENT_PROVIDERS.find((p) => p.id === providerId);
    if (!provider) {
      return { ok: false, error: 'Please select Telebirr, CBE Birr, or Safaricom.' };
    }

    const phone = user.phoneNumber ? this.normalizeEthiopianPhone(user.phoneNumber) : null;
    if (!phone) {
      return {
        ok: false,
        error: 'No registered Ethiopian phone number found on this account.',
      };
    }

    const amountBirr = Math.floor(amountBirrRaw);
    if (!Number.isFinite(amountBirr) || amountBirr < 50) {
      return { ok: false, error: 'Minimum withdrawal is 50 Birr.' };
    }
    if ((user.balanceBirr ?? 0) < amountBirr) {
      return { ok: false, error: 'Insufficient Birr balance available to withdraw.' };
    }
    // Hold requested funds immediately so they cannot be double-spent while awaiting operator payout
    user.balanceBirr = (user.balanceBirr ?? 0) - amountBirr;

    const tx: TransactionRecord = {
      id: `tx_${crypto.randomUUID()}`,
      userId,
      playerName: user.displayName,
      type: 'withdraw',
      amountBirr,
      balanceDeltaBirr: -amountBirr,
      method: provider.name,
      destinationPhone: phone,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.data.transactions.unshift(tx);
    if (this.data.transactions.length > 500) {
      this.data.transactions.length = 500;
    }
    this.flushSync();
    void syncTransactionToSupabase(tx);
    void syncPlayerToSupabase(user);
    return { ok: true, user: this.toPublicProfile(user), transaction: tx };
  }

  public reviewWithdrawal(
    txId: string,
    approve: boolean,
    reviewNote = ''
  ):
    | { ok: true; transaction: TransactionRecord; userId: string }
    | { ok: false; error: string } {
    const tx = this.data.transactions.find((t) => t.id === txId && t.type === 'withdraw');
    if (!tx) {
      return { ok: false, error: 'Withdrawal request not found.' };
    }
    if (tx.status !== 'pending') {
      return { ok: false, error: 'This withdrawal request has already been processed.' };
    }
    const user = this.data.users[tx.userId];
    if (!user) {
      return { ok: false, error: 'Player account not found.' };
    }

    if (approve) {
      tx.status = 'completed';
      tx.reviewNote = reviewNote.trim().slice(0, 120) || 'Accepted & paid by Operator';
      user.totalWithdrawnBirr = Number(((user.totalWithdrawnBirr ?? 0) + tx.amountBirr).toFixed(2));
    } else {
      tx.status = 'rejected';
      tx.reviewNote = reviewNote.trim().slice(0, 120) || 'Withdrawal rejected & refunded by Operator';
      user.balanceBirr = (user.balanceBirr ?? 0) + tx.amountBirr;
    }
    this.flushSync();
    void syncTransactionToSupabase(tx);
    void syncPlayerToSupabase(user);
    return { ok: true, transaction: tx, userId: user.id };
  }

  public getOperatorWithdrawals(): TransactionRecord[] {
    const withdrawals = this.data.transactions
      .filter((t) => t.type === 'withdraw')
      .map((t) => ({
        ...t,
        destinationPhone: t.destinationPhone || this.data.users[t.userId]?.phoneNumber || '',
      }));
    const pending = withdrawals.filter((t) => t.status === 'pending');
    const reviewed = withdrawals.filter((t) => t.status !== 'pending').slice(0, 30);
    return [...pending, ...reviewed];
  }

  public getPendingWithdrawalsCount(): number {
    return this.data.transactions.filter((t) => t.type === 'withdraw' && t.status === 'pending')
      .length;
  }

  public getPlayerTransactions(userId: string): TransactionRecord[] {
    return this.data.transactions
      .filter((tx) => tx.userId === userId)
      .slice(0, 40)
      .map((tx) => ({
        ...tx,
        // Avoid sending full base64 screenshots repeatedly in general list unless needed
        screenshotDataUrl: tx.screenshotDataUrl ? 'attached' : undefined,
      }));
  }

  // Operator / Hold Controls
  public getOperatorStatus(): {
    envConfigured: boolean;
    needsClaim: boolean;
  } {
    const envPasscode = (process.env.OPERATOR_PASSCODE ?? '').trim();
    if (envPasscode.length > 0) {
      return { envConfigured: true, needsClaim: false };
    }
    return {
      envConfigured: false,
      needsClaim: !this.data.operatorPasswordHash,
    };
  }

  public claimOperatorPasscode(
    passcode: string
  ): { ok: true; token: string } | { ok: false; error: string } {
    const envPasscode = (process.env.OPERATOR_PASSCODE ?? '').trim();
    if (envPasscode.length > 0) {
      return { ok: false, error: 'Operator passcode is configured via environment secret.' };
    }
    if (this.data.operatorPasswordHash) {
      return { ok: false, error: 'Operator passcode has already been claimed.' };
    }
    if (passcode.length < 6 || passcode.length > 72) {
      return { ok: false, error: 'Operator passcode must be 6 to 72 characters.' };
    }
    this.data.operatorPasswordHash = hashPassword(passcode);
    this.flushSync();
    return { ok: true, token: this.signToken({ sub: 'operator', role: 'operator' }) };
  }

  public loginOperator(
    passcodeOrUsername: string,
    passcodeRaw?: string
  ): { ok: true; token: string } | { ok: false; error: string } {
    const query = passcodeOrUsername.trim().toLowerCase();
    const passcode = passcodeRaw !== undefined ? passcodeRaw.trim() : query;

    // 1. Check custom operators
    const foundOp = Object.values(this.data.operators).find(
      (op) => op.username === query || (passcodeRaw === undefined && op.username === 'operator')
    );
    if (foundOp) {
      if (!foundOp.active) {
        return { ok: false, error: 'This operator account has been deactivated.' };
      }
      const verifyTarget = passcodeRaw !== undefined ? passcode : query;
      if (verifyPassword(verifyTarget, foundOp.passwordHash)) {
        return {
          ok: true,
          token: this.signToken({ sub: foundOp.id, role: 'operator', operatorId: foundOp.id }),
        };
      }
    }

    // 2. Fallback to legacy single operator passcode / env passcode
    const envPasscode = (process.env.OPERATOR_PASSCODE ?? '').trim();
    if (envPasscode.length > 0) {
      if (safeStringEqual(query, envPasscode) || (passcodeRaw !== undefined && safeStringEqual(passcode, envPasscode))) {
        return { ok: true, token: this.signToken({ sub: 'legacy_operator', role: 'operator' }) };
      }
    }
    if (this.data.operatorPasswordHash && verifyPassword(query, this.data.operatorPasswordHash)) {
      return { ok: true, token: this.signToken({ sub: 'legacy_operator', role: 'operator' }) };
    }

    return { ok: false, error: 'Invalid operator username or passcode.' };
  }

  // --- Super Admin & Multi-Operator Management ---
  public getSuperAdminStatus(): { envConfigured: boolean; needsClaim: boolean } {
    const envPass = (process.env.SUPER_ADMIN_PASSCODE ?? '').trim();
    if (envPass.length > 0) {
      return { envConfigured: true, needsClaim: false };
    }
    return {
      envConfigured: false,
      needsClaim: !this.data.superAdminPasswordHash,
    };
  }

  public claimSuperAdmin(passcode: string): { ok: true; token: string } | { ok: false; error: string } {
    const envPass = (process.env.SUPER_ADMIN_PASSCODE ?? '').trim();
    if (envPass.length > 0) {
      return { ok: false, error: 'Super Admin passcode is configured via environment secret.' };
    }
    if (this.data.superAdminPasswordHash) {
      return { ok: false, error: 'Super Admin passcode has already been claimed.' };
    }
    if (passcode.length < 6 || passcode.length > 72) {
      return { ok: false, error: 'Super Admin passcode must be 6 to 72 characters.' };
    }
    this.data.superAdminPasswordHash = hashPassword(passcode);
    this.flushSync();
    return { ok: true, token: this.signToken({ sub: 'super_admin', role: 'super_admin' }) };
  }

  public loginSuperAdmin(passcode: string): { ok: true; token: string } | { ok: false; error: string } {
    const envPass = (process.env.SUPER_ADMIN_PASSCODE ?? '').trim();
    if (envPass.length > 0) {
      if (!safeStringEqual(passcode, envPass)) {
        return { ok: false, error: 'Invalid Super Admin passcode.' };
      }
      return { ok: true, token: this.signToken({ sub: 'super_admin', role: 'super_admin' }) };
    }
    if (!this.data.superAdminPasswordHash) {
      return { ok: false, error: 'Super Admin has not been set up yet.' };
    }
    if (!verifyPassword(passcode, this.data.superAdminPasswordHash)) {
      return { ok: false, error: 'Invalid Super Admin passcode.' };
    }
    return { ok: true, token: this.signToken({ sub: 'super_admin', role: 'super_admin' }) };
  }

  public getOperators(): Array<{ id: string; username: string; active: boolean; createdAt: string }> {
    return Object.values(this.data.operators).map((op) => ({
      id: op.id,
      username: op.username,
      active: op.active,
      createdAt: op.createdAt,
    }));
  }

  public addOperator(
    usernameRaw: string,
    passcodeRaw: string
  ): { ok: true; operators: Array<{ id: string; username: string; active: boolean; createdAt: string }> } | { ok: false; error: string } {
    const username = usernameRaw.trim().toLowerCase();
    if (username.length < 3 || username.length > 32) {
      return { ok: false, error: 'Operator username must be 3 to 32 characters.' };
    }
    const passcode = passcodeRaw.trim();
    if (passcode.length < 6 || passcode.length > 72) {
      return { ok: false, error: 'Operator password must be 6 to 72 characters.' };
    }
    const exists = Object.values(this.data.operators).some((op) => op.username === username);
    if (exists) {
      return { ok: false, error: 'An operator with this username already exists.' };
    }

    const id = `op_${crypto.randomUUID()}`;
    const newOp: StoredOperator = {
      id,
      username,
      passwordHash: hashPassword(passcode),
      active: true,
      createdAt: new Date().toISOString(),
    };
    this.data.operators[id] = newOp;
    this.flushSync();
    return { ok: true, operators: this.getOperators() };
  }

  public removeOperator(operatorId: string): { ok: true; operators: Array<{ id: string; username: string; active: boolean; createdAt: string }> } | { ok: false; error: string } {
    if (!this.data.operators[operatorId]) {
      return { ok: false, error: 'Operator not found.' };
    }
    delete this.data.operators[operatorId];
    this.flushSync();
    return { ok: true, operators: this.getOperators() };
  }

  public toggleOperator(operatorId: string): { ok: true; operators: Array<{ id: string; username: string; active: boolean; createdAt: string }> } | { ok: false; error: string } {
    const op = this.data.operators[operatorId];
    if (!op) {
      return { ok: false, error: 'Operator not found.' };
    }
    op.active = !op.active;
    this.flushSync();
    return { ok: true, operators: this.getOperators() };
  }

  public getRoomConfig() {
    return this.data.roomConfig;
  }

  public updateRoomConfig(update: {
    holdPercentage?: number;
    seatCapacity?: SeatCapacity;
    theme?: RoomTheme;
  }) {
    if (typeof update.holdPercentage === 'number' && Number.isFinite(update.holdPercentage)) {
      this.data.roomConfig.holdPercentage = Math.min(
        100,
        Math.max(20, Math.round(update.holdPercentage))
      );
    }
    if (
      update.seatCapacity !== undefined &&
      ([4, 6, 8, 10] as const).includes(update.seatCapacity)
    ) {
      this.data.roomConfig.seatCapacity = update.seatCapacity;
    }
    if (update.theme === 'golden_treasure') {
      this.data.roomConfig.theme = 'golden_treasure';
    }
    this.flushSync();
    void syncRoomConfigToSupabase(this.data.roomConfig);
    return this.data.roomConfig;
  }

  public getTotalRegisteredPlayers(): number {
    return Object.keys(this.data.users).length;
  }
}
