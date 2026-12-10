import http from "node:http";

/**
 * Mock Orchard Clinic API for scripts/sync-content-to-orchard.mjs self-tests.
 * Usage: node scripts/migration-selftest/mock-orchard.mjs  (port 4599)
 * Control endpoint: POST /mock/control {reset?:bool, failTitles?:string[]}
 */
const state = {
  services: [],
  doctors: [],
  users: [
    { userId: "u1", userName: "dr.negar", email: "negar@clinic.test" },
    { userId: "u2", userName: "dr.amir", email: "amir@clinic.test" },
  ],
  failTitles: [],
};

function json(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  let data = {};
  try {
    data = body ? JSON.parse(body) : {};
  } catch {
    data = {};
  }
  const url = new URL(req.url, "http://mock");

  if (url.pathname === "/mock/control" && req.method === "POST") {
    if (data.reset) {
      state.services = [];
      state.doctors = [];
    }
    if (Array.isArray(data.failTitles)) state.failTitles = data.failTitles;
    return json(res, 200, {
      ok: true,
      services: state.services.length,
      doctors: state.doctors.length,
      failTitles: state.failTitles,
    });
  }

  if (url.pathname === "/api/auth/login" && req.method === "POST") {
    return json(res, 200, { tokens: { accessToken: "mock-token", refreshToken: "r" } });
  }

  if ((req.headers.authorization ?? "") !== "Bearer mock-token") {
    return json(res, 401, { error: "unauthorized" });
  }

  if (url.pathname === "/api/clinic/admin/services") return json(res, 200, state.services);
  if (url.pathname === "/api/clinic/admin/doctors") return json(res, 200, state.doctors);
  if (url.pathname === "/api/clinic/admin/users/linkable") return json(res, 200, state.users);

  if (url.pathname === "/api/clinic/services" && req.method === "POST") {
    if (state.failTitles.includes(data.Title)) return json(res, 500, { error: "mock_failure" });
    const item = {
      contentItemId: "svc-" + (state.services.length + 1),
      legacySourceId: data.LegacySourceId,
      titleFa: data.Title,
      title: data.Title,
    };
    state.services.push(item);
    return json(res, 200, item);
  }

  if (url.pathname === "/api/clinic/doctors" && req.method === "POST") {
    if (state.failTitles.includes(data.FullName)) return json(res, 500, { error: "mock_failure" });
    const item = {
      contentItemId: "doc-" + (state.doctors.length + 1),
      legacySourceId: data.LegacySourceId,
      nameFa: data.FullName,
      fullName: data.FullName,
      doctorUserId: data.LinkedUserId || null,
    };
    state.doctors.push(item);
    return json(res, 200, item);
  }

  json(res, 404, { error: "not_found" });
});

server.listen(4599, "127.0.0.1", () => console.log("mock orchard ready on 4599"));
