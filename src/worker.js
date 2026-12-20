const ALLOWED_STATUSES = new Set([
    "New",
    "Contacted",
    "Site Visit",
    "Quotation Sent",
    "Follow-up",
    "Confirmed",
    "Completed",
    "Lost"
]);

const SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
};

function json(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
            ...SECURITY_HEADERS
        }
    });
}

function base64UrlToUint8Array(input) {
    const padded = input.replace(/-/g, "+").replace(/_/g, "/") +
        "=".repeat((4 - (input.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

async function verifyCloudflareAccessJwt(request, env) {
    const url = new URL(request.url);
    const isLocalHost =
        url.hostname === "localhost" || url.hostname === "127.0.0.1";

    if (isLocalHost && env.ALLOW_LOCAL_DEV_ADMIN === "true") {
        return { ok: true, email: "local-dev@localhost" };
    }

    if (!env.CF_ACCESS_TEAM_DOMAIN || !env.CF_ACCESS_AUD) {
        return { ok: false, reason: "Admin authentication not configured" };
    }

    const token = request.headers.get("Cf-Access-Jwt-Assertion");
    if (!token) {
        return { ok: false, reason: "Missing Cloudflare Access token" };
    }

    const parts = token.split(".");
    if (parts.length !== 3) {
        return { ok: false, reason: "Invalid token format" };
    }

    try {
        const header = JSON.parse(
            new TextDecoder().decode(base64UrlToUint8Array(parts[0]))
        );
        const payload = JSON.parse(
            new TextDecoder().decode(base64UrlToUint8Array(parts[1]))
        );

        const now = Math.floor(Date.now() / 1000);
        if (!payload.exp || payload.exp < now) {
            return { ok: false, reason: "Token expired" };
        }

        const expectedIssuer = `https://${env.CF_ACCESS_TEAM_DOMAIN}`;
        if (payload.iss !== expectedIssuer) {
            return { ok: false, reason: "Invalid token issuer" };
        }

        const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
        if (!audList.includes(env.CF_ACCESS_AUD)) {
            return { ok: false, reason: "Invalid token audience" };
        }

        const certsRes = await fetch(
            `${expectedIssuer}/cdn-cgi/access/certs`,
            { cf: { cacheTtl: 300 } }
        );
        if (!certsRes.ok) {
            return { ok: false, reason: "Unable to fetch Access certs" };
        }

        const { keys } = await certsRes.json();
        const jwk = (keys || []).find(k => k.kid === header.kid);
        if (!jwk) {
            return { ok: false, reason: "Signing key not found" };
        }

        const cryptoKey = await crypto.subtle.importKey(
            "jwk",
            jwk,
            { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
            false,
            ["verify"]
        );

        const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
        const signature = base64UrlToUint8Array(parts[2]);

        const verified = await crypto.subtle.verify(
            "RSASSA-PKCS1-v1_5",
            cryptoKey,
            signature,
            signedData
        );

        if (!verified) {
            return { ok: false, reason: "Invalid token signature" };
        }

        return { ok: true, email: payload.email || "admin" };
    } catch {
        return { ok: false, reason: "Token verification failed" };
    }
}

async function verifyTurnstile(token, env) {
    if (!token || !env.TURNSTILE_SECRET) {
        return false;
    }

    const body = new FormData();
    body.append("secret", env.TURNSTILE_SECRET);
    body.append("response", token);

    const response = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        { method: "POST", body }
    );

    if (!response.ok) return false;
    const result = await response.json();
    return result.success === true;
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        // Public enquiry submission endpoint
        if (url.pathname === "/api/enquiries" && request.method === "POST") {
            try {
                const raw = await request.text();
                if (raw.length > 10000) {
                    return json({ error: "Request too large" }, 413);
                }

                const data = JSON.parse(raw);

                const name = String(data.name || "").trim();
                const phone = String(data.phone || "").trim();
                const service = String(data.service || "").trim();
                const location = String(data.location || "").trim();
                const message = String(data.message || "").trim();

                if (
                    !name ||
                    name.length > 100 ||
                    !/^\d{10}$/.test(phone) ||
                    !service ||
                    service.length > 100 ||
                    !location ||
                    location.length > 100 ||
                    message.length > 1000 ||
                    data.consent !== true
                ) {
                    return json({ error: "Invalid enquiry details" }, 400);
                }

                const valid = await verifyTurnstile(data.turnstileToken, env);
                if (!valid) {
                    return json({ error: "Security verification failed" }, 403);
                }

                await env.DB.prepare(
                    `INSERT INTO enquiries (name, phone, service, location, message)
                     VALUES (?, ?, ?, ?, ?)`
                )
                    .bind(name, phone, service, location, message)
                    .run();

                return json({ success: true }, 201);
            } catch {
                return json({ error: "Unable to save enquiry" }, 500);
            }
        }

        // Protected Admin API endpoints (fail-closed without Cloudflare Access)
        if (url.pathname.startsWith("/api/admin/")) {
            const auth = await verifyCloudflareAccessJwt(request, env);
            if (!auth.ok) {
                return json({ error: auth.reason }, 403);
            }

            if (url.pathname === "/api/admin/enquiries" && request.method === "GET") {
                try {
                    const { results } = await env.DB.prepare(
                        `SELECT id, name, phone, service, location, message,
                                status, quotation_amount, created_at
                         FROM enquiries
                         ORDER BY created_at DESC, id DESC
                         LIMIT 200`
                    ).all();

                    return json(results || []);
                } catch {
                    return json({ error: "Unable to load enquiries" }, 500);
                }
            }

            const match = url.pathname.match(/^\/api\/admin\/enquiries\/(\d+)$/);
            if (match && request.method === "PATCH") {
                try {
                    const id = Number(match[1]);
                    const raw = await request.text();
                    if (raw.length > 4000) {
                        return json({ error: "Request too large" }, 413);
                    }

                    const data = JSON.parse(raw);
                    const updates = [];
                    const bindings = [];

                    if (data.status !== undefined) {
                        const status = String(data.status).trim();
                        if (!ALLOWED_STATUSES.has(status)) {
                            return json({ error: "Invalid status value" }, 400);
                        }
                        updates.push("status = ?");
                        bindings.push(status);
                    }

                    if (data.quotation_amount !== undefined) {
                        if (data.quotation_amount === null || data.quotation_amount === "") {
                            updates.push("quotation_amount = NULL");
                        } else {
                            const amount = Number(data.quotation_amount);
                            if (!Number.isFinite(amount) || amount < 0 || amount > 1e9) {
                                return json({ error: "Invalid quotation amount" }, 400);
                            }
                            updates.push("quotation_amount = ?");
                            bindings.push(amount);
                        }
                    }

                    if (updates.length === 0) {
                        return json({ error: "No valid fields to update" }, 400);
                    }

                    bindings.push(id);
                    const result = await env.DB.prepare(
                        `UPDATE enquiries SET ${updates.join(", ")} WHERE id = ?`
                    )
                        .bind(...bindings)
                        .run();

                    if (!result.meta || result.meta.changes === 0) {
                        return json({ error: "Enquiry not found" }, 404);
                    }

                    return json({ success: true });
                } catch {
                    return json({ error: "Unable to update enquiry" }, 500);
                }
            }

            return json({ error: "Not found" }, 404);
        }

        if (url.pathname.startsWith("/api/")) {
            return json({ error: "Not found" }, 404);
        }

        // Static assets with security headers
        const assetResponse = await env.ASSETS.fetch(request);
        const headers = new Headers(assetResponse.headers);
        for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
            if (!headers.has(key)) {
                headers.set(key, value);
            }
        }
        return new Response(assetResponse.body, {
            status: assetResponse.status,
            statusText: assetResponse.statusText,
            headers
        });
    }
};
