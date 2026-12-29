import { useState } from "react";
import { X, Download, LogOut } from "lucide-react";
type Action = "login" | "create" | "restore" | "logout" | "backup";
export function Account({
  initial,
  close,
  name,
  run,
  guestData,
}: {
  initial: string;
  close: () => void;
  name: string;
  run: (
    action: Action,
    alias: string,
    password: string,
    file?: File,
  ) => Promise<void>;
  guestData: boolean;
}) {
  const [mode, select] = useState<Action>("login"),
    [alias, set] = useState(initial),
    [password, pass] = useState(""),
    [file, pick] = useState<File>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function act(a: Action) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await run(a, alias.trim(), password, file);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="section narrow">
      <div className="head">
        <h1>{name || "本地账号"}</h1>
        <button
          className="icon"
          aria-label="返回"
          disabled={busy}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {name ? (
        <div className="account">
          <p>学习记录保存在此浏览器。换手机或清理浏览器数据前，请导出备份。</p>
          <button
            className="yellow full"
            disabled={busy}
            onClick={() => act("backup")}
          >
            <Download size={20} />
            导出加密备份
          </button>
          <button
            className="signout full"
            disabled={busy}
            onClick={() => act("logout")}
          >
            <LogOut size={19} />
            退出账号
          </button>
        </div>
      ) : (
        <>
          <div className="segments">
            {(["login", "create", "restore"] as const).map((item, i) => (
              <button
                key={item}
                disabled={busy}
                aria-pressed={item === mode}
                onClick={() => {
                  select(item);
                  pass("");
                  fail("");
                }}
              >
                {["登录", "创建账号", "恢复备份"][i]}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(mode);
            }}
          >
            <p className="helper">
              {mode === "restore"
                ? "输入备份密码，恢复为新的本地账号。不会覆盖已有记录。"
                : mode === "login"
                  ? "仅登录这台设备上的账号。首次使用请选择「创建账号」。"
                  : "记录只保存在此浏览器，密码无法找回。" +
                    (guestData ? "当前访客记录会移入新账号。" : "")}
            </p>
            {mode === "restore" && (
              <label>
                备份文件
                <input
                  type="file"
                  required
                  accept=".yuli"
                  onChange={(e) => pick(e.target.files?.[0])}
                />
              </label>
            )}
            <label>
              {mode === "restore" ? "新账号昵称" : "昵称"}
              <input
                maxLength={24}
                value={alias}
                required
                onChange={(e) => set(e.target.value)}
                autoComplete="username"
              />
            </label>
            <label>
              {mode === "restore" ? "备份密码" : "密码"}
              <input
                type="password"
                value={password}
                minLength={6}
                required
                onChange={(e) => pass(e.target.value)}
                autoComplete={
                  mode === "create" ? "new-password" : "current-password"
                }
                placeholder="至少 6 位"
              />
            </label>
            <button className="yellow full" disabled={busy}>
              {busy
                ? "处理中…"
                : mode === "login"
                  ? "登录"
                  : mode === "restore"
                    ? "导入备份"
                    : "创建账号"}
            </button>
          </form>
          {initial && (
            <button className="full" disabled={busy} onClick={close}>
              以访客身份继续
            </button>
          )}
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
export type { Action };
