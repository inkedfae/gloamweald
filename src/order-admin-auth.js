function decodePart(value) {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
}

export async function adminIdentity(request, env) {
  const host = new URL(request.url).hostname;
  if (!env.ORDER_ADMIN_HOST || host !== env.ORDER_ADMIN_HOST ||
      !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_HOST || "") ||
      !env.ACCESS_AUDIENCE || !env.ORDER_ADMIN_EMAIL) return null;
  const token = request.headers.get("Cf-Access-Jwt-Assertion") || "";
  if (token.length > 12000) return null;
  try {
    const [header, payload, signature, extra] = token.split(".");
    if (!signature || extra !== undefined) return null;
    const decoder = new TextDecoder();
    const { alg, kid } = JSON.parse(decoder.decode(decodePart(header)));
    const claims = JSON.parse(decoder.decode(decodePart(payload)));
    const now = Date.now() / 1000;
    const issuer = `https://${env.ACCESS_TEAM_HOST}`;
    if (alg !== "RS256" || claims.iss !== issuer || !Array.isArray(claims.aud) || !claims.aud.includes(env.ACCESS_AUDIENCE) ||
        !claims.sub || !(claims.exp > now) || (claims.nbf && claims.nbf > now) ||
        claims.email?.toLowerCase() !== env.ORDER_ADMIN_EMAIL.toLowerCase()) return null;
    const response = await fetch(`${issuer}/cdn-cgi/access/certs`, { cf: { cacheTtl: 300 } });
    if (!response.ok) return null;
    const { keys } = await response.json();
    const jwk = keys.find((entry) => entry.kid === kid);
    if (!jwk) return null;
    const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
    const key = await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["verify"]);
    const valid = await crypto.subtle.verify(algorithm.name, key, decodePart(signature), new TextEncoder().encode(`${header}.${payload}`));
    return valid ? claims.email : null;
  } catch {
    return null;
  }
}
