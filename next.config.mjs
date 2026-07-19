/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // ネイティブモジュール(SQLite)はサーバ側でバンドルせず外部依存として扱う
  experimental: {
    serverComponentsExternalPackages: ["better-sqlite3"],
  },
};

export default nextConfig;
