#!/usr/bin/env node
/** The server on a person's own computer, started by Claude. */
import { homedir } from "node:os";
import { join } from "node:path";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { toFolder } from "./save.js";
import { createServer } from "./server.js";

const folder = process.env["MASEN_MAPS"] ?? join(homedir(), "masen-maps");
serveStdio(() => createServer(toFolder(folder)));
