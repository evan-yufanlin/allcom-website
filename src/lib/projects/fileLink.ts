// 參考檔案暫時連結（docs/project-files-spec.md 第 3.6 節）：手機以外部 App（如 Adobe）開啟時不帶登入 cookie，
// 下載網址附上限定單一檔案版次、有效期限之簽章。純模組：金鑰由呼叫端傳入。
import { SignJWT, jwtVerify } from "jose";

export const FILE_LINK_HOURS = 6;
const AUD = "allcom-file";

const key = (secret: string) => new TextEncoder().encode(secret);
const subject = (code: string, id: number, version: number) => `${code}/${id}/${version}`;

export async function signFileLink(code: string, id: number, version: number, secret: string, now = Date.now()): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUD)
    .setSubject(subject(code, id, version))
    .setIssuedAt(Math.floor(now / 1000))
    .setExpirationTime(Math.floor(now / 1000) + FILE_LINK_HOURS * 3600)
    .sign(key(secret));
}

/** 簽章正確、未過期且為同一檔案版次 */
export async function verifyFileLink(token: string | null, code: string, id: number, version: number, secret: string, now = Date.now()): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, key(secret), { algorithms: ["HS256"], audience: AUD, currentDate: new Date(now) });
    return payload.sub === subject(code, id, version);
  } catch {
    return false;
  }
}
