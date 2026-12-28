import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
const simulation = "DiffractionLab";
const suites = {
  baton: {
    list_simulations: {},
    compare_simulations: { simulations: [simulation, "OpticsLab"] },
    fleet_status: {},
    check_template_drift: { simulation },
    audit_accessibility: {},
    check_fleet_health: { simulation },
    capture_prepared_screenshot: { simulation: "OpticsLab" },
  },
};
for (const [server, cases] of Object.entries(suites))
  test(server, async (t) => {
    const client = new Client({ name: "smoke", version: "1" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [resolve(import.meta.dirname, server + ".mjs")],
      }),
    );
    try {
      const { tools } = await client.listTools();
      assert.deepEqual(
        tools.map((x) => x.name).sort(),
        Object.keys(cases).sort(),
      );
      for (const [name, args] of Object.entries(cases))
        await t.test(name, async () => {
          const res = await client.callTool({ name, arguments: args });
          assert.ok(!res.isError, res.content[0]?.text);
          if (name === "capture_prepared_screenshot") {
            assert.equal(res.content[0].type, "image");
            assert.ok(res.content[0].data.startsWith("iVBOR"));
            return;
          }
          const data = res.structuredContent;
          assert.ok(data);
          if ("exitCode" in data) assert.ok([0, 1].includes(data.exitCode));
          if (data.simulations)
            assert.ok(data.simulations.some((s) => s.name === simulation));
          if (name === "audit_accessibility")
            assert.ok(data.results.some((r) => r.sim === simulation));
          if (name === "fleet_status")
            assert.ok(data.results.some((r) => r.name === simulation));
        });
      const bad = { name: "fleet_status", arguments: { simulation: "../" } };
      assert.equal((await client.callTool(bad)).isError, true);
    } finally {
      await client.close();
    }
  });
