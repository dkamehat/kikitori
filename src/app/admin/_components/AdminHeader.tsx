"use client";

import { adminApi } from "../_lib/adminApi";
import styles from "../admin.module.css";

export function AdminHeader() {
  async function handleLogout() {
    try {
      await adminApi.logout();
    } finally {
      window.location.href = "/admin";
    }
  }

  return (
    <div className={styles.topbar}>
      <div className={styles.topbarInner}>
        <a className={styles.brand} href="/admin">
          Kiki<span>tori</span> 管理画面
        </a>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <a href="/" className="btn btn-ghost btn-sm">
            トップへ
          </a>
          <button className="btn btn-ghost btn-sm" onClick={handleLogout}>
            ログアウト
          </button>
        </div>
      </div>
    </div>
  );
}
