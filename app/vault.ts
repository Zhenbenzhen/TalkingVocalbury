import { fresh, type Profile } from "./planner.ts";
type Box = {
  iv: Uint8Array<ArrayBuffer>;
  cipher: ArrayBuffer;
  salt: Uint8Array<ArrayBuffer>;
};
type Row = { rev: number; box?: Box; profile?: Profile };
type Session = {
  id: string;
  key?: CryptoKey;
  salt?: Uint8Array<ArrayBuffer>;
  rev: number;
};
const encoder = new TextEncoder();
async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const input = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    input,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
async function seal(
  p: Profile,
  key: CryptoKey,
  salt: Uint8Array<ArrayBuffer>,
): Promise<Box> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(JSON.stringify(p)),
  );
  return { iv, cipher, salt };
}
async function open(box: Box, key: CryptoKey) {
  const value = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: box.iv },
    key,
    box.cipher,
  );
  const p = JSON.parse(new TextDecoder().decode(value)) as Profile;
  if (
    p.version !== 3 ||
    !p.records ||
    !p.rounds ||
    !Array.isArray(p.custom) ||
    p.goal < 1 ||
    p.goal > 300
  )
    throw Error("无效的备份");
  return p;
}
const store = "profiles";
export function database() {
  return new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open("TalkingVocalbury-v3", 1);
    r.onupgradeneeded = () => r.result.createObjectStore(store);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function read(db: IDBDatabase, id: string): Promise<Row | undefined> {
  return new Promise((resolve, reject) => {
    const r = db.transaction(store).objectStore(store).get(id);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
const guestId = "guest";
export async function guest(db: IDBDatabase) {
  const row = await read(db, guestId);
  return {
    account: { id: guestId, rev: row?.rev || 0 } as Session,
    p: row?.profile || fresh(),
  };
}
export async function login(db: IDBDatabase, name: string, password: string) {
  const id = "name:" + name.trim();
  const row = await read(db, id);
  if (!row?.box)
    throw Error("这台设备没有此账号。可创建账号，或导入原设备的备份。");
  const { salt } = row.box;
  const key = await derive(password, salt);
  try {
    return {
      account: { id, rev: row.rev, key, salt },
      p: await open(row.box, key),
    };
  } catch {
    throw Error("密码不正确或记录已损坏。");
  }
}
export async function create(
  db: IDBDatabase,
  name: string,
  password: string,
  p: Profile,
  fromGuest?: Session,
) {
  if (!name.trim() || name.trim().length > 24 || password.length < 6)
    throw Error("请填写昵称和至少 6 位密码。");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(password, salt),
    id = "name:" + name.trim();
  const account = { id, key, salt, rev: 0 };
  await save(db, account, p, fromGuest);
  return account;
}
export async function save(
  db: IDBDatabase,
  a: Session,
  p: Profile,
  fromGuest?: Session,
) {
  const rev = a.rev;
  const row: Row = { rev: rev + 1 };
  if (a.key && a.salt) row.box = await seal(p, a.key, a.salt);
  else if (a.id === guestId) row.profile = p;
  else throw Error("请重新登录。");
  await new Promise<void>((res, rej) => {
    const t = db.transaction(store, "readwrite"),
      os = t.objectStore(store),
      r = os.get(a.id);
    let err = "记录未保存，请检查设备可用空间。";
    t.oncomplete = () => {
      a.rev = row.rev;
      res();
    };
    t.onabort = () => rej(Error(err));
    r.onsuccess = () => {
      if ((r.result?.rev || 0) !== rev) {
        err =
          !rev && a.id !== guestId
            ? "此昵称已经注册，请换一个。"
            : "其他页面修改过记录，请先备份再刷新。";
        t.abort();
        return;
      }
      os.put(row, a.id);
      if (fromGuest?.id === guestId) {
        const g = os.get(guestId);
        g.onsuccess = () => {
          if ((g.result?.rev || 0) !== fromGuest.rev) {
            err = "访客记录发生变化，请刷新后重试。";
            t.abort();
            return;
          }
          os.put({ rev: fromGuest.rev + 1, profile: fresh() }, guestId);
        };
      }
    };
  });
}
export async function backup(a: Session, p: Profile) {
  if (!a.key || !a.salt) throw Error("请先创建本地账号。");
  const b = await seal(p, a.key, a.salt);
  return new Blob(["YL03", b.salt, b.iv, b.cipher], {
    type: "application/octet-stream",
  });
}
export async function restore(bytes: ArrayBuffer, password: string) {
  if (
    bytes.byteLength > 64 * 1024 * 1024 ||
    new TextDecoder().decode(bytes.slice(0, 4)) !== "YL03"
  )
    throw Error("请选择 .yuli 备份文件。");
  const salt = new Uint8Array(bytes.slice(4, 20)),
    iv = new Uint8Array(bytes.slice(20, 32));
  try {
    return await open(
      { salt, iv, cipher: bytes.slice(32) },
      await derive(password, salt),
    );
  } catch {
    throw Error("备份密码错误或文件不完整。");
  }
}
export type { Session };
