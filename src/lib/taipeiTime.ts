// 台北時間顯示（YYYY/MM/DD HH:mm:ss）。不經瀏覽器語系格式化，伺服器與瀏覽器輸出一致（避免 React hydration 不符）。
// 台灣無日光節約時間，固定 UTC+8。
const pad = (n: number) => String(n).padStart(2, "0");

export function taipeiTime(iso: string | Date): string {
  const d = new Date(new Date(iso).getTime() + 8 * 3600e3);
  return `${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}
